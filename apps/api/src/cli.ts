import { parseArgs } from "node:util";
import "reflect-metadata";
import { type Actor, emailSchema } from "@unite/contracts";
import { AccessService } from "./accounts/access.service.js";
import { AccountsService } from "./accounts/accounts.service.js";
import { GoogleService } from "./accounts/google.service.js";
import { couldJoin } from "./accounts/members.js";
import { PhotosService } from "./accounts/photos.service.js";
import { ActorsService } from "./actors/actors.service.js";
import { connect, databaseUrl, migrateDatabase } from "./database/database.js";
import { feedState } from "./database/schema.js";
import { forgetUnreadableSecrets } from "./encryption.js";
import { SyncService } from "./sync/sync.service.js";

const USAGE = `Usage:
  set-email <email> <name>   Say with which Google account a person signs in from now on
  add-agent <name>           Add an agent and print its access token
  new-token <name>           Print a new access token for an agent. The old one stops working
  list                       List everyone, with their ids
  disable <name>             Take away the access of a person and their agent, or of an agent
  enable <name>              Let a person in again
  forget-secrets             Run if ENCRYPTION_KEY is lost. People then allow again what they had allowed
  after-restore              Run once after restoring a backup, so that clients load everything again`;

const { positionals } = parseArgs({ allowPositionals: true });
const [command, ...rest] = positionals.filter((argument) => argument !== "--");
const name = rest.join(" ").trim();

/** Something the person at the keyboard can do something about. */
class Problem extends Error {}

await migrateDatabase(databaseUrl());
const db = connect(databaseUrl());
const actors = new ActorsService(db);
const access = new AccessService(db, actors);
const sync = new SyncService(db, actors);
const accounts = new AccountsService(
  db,
  actors,
  access,
  new GoogleService(),
  sync,
  new PhotosService(db, sync),
);

async function find(kind?: Actor["kind"], wanted = name): Promise<Actor> {
  if (!wanted) throw new Problem(USAGE);
  const found = (await actors.list()).filter((each) => each.name === wanted || each.id === wanted);
  const [actor] = found;
  if (!actor) throw new Problem("Nobody has this name.");
  if (found.length > 1) throw new Problem("Several have this name. Use the id from `list`.");
  if (kind && actor.kind !== kind) {
    throw new Problem(kind === "agent" ? "Only agents have tokens." : "This is an agent.");
  }
  return actor;
}

function readAddress() {
  const [address, ...words] = rest;
  const email = emailSchema.safeParse(address);
  const person = words.join(" ").trim();
  if (!email.success || !person) throw new Problem(USAGE);
  return { email: email.data, person };
}

const commands: Record<string, () => Promise<void>> = {
  async "set-email"() {
    const { email, person } = readAddress();
    const actor = await find("human", person);
    await accounts.setEmail(actor.id, email);
    console.log(`${actor.name} now signs in with the Google account ${email}.`);
  },
  async "add-agent"() {
    if (!name) throw new Problem(USAGE);
    const { actor, token } = await actors.createAgent(name);
    console.log(`Added ${actor.name}. This token is shown only once:\n\n${token}\n`);
  },
  async "new-token"() {
    const actor = await find("agent");
    const token = await actors.renewToken(actor.id);
    console.log(`New token for ${actor.name}, shown only once:\n\n${token}\n`);
  },
  async list() {
    for (const { id, kind, name, disabled } of await actors.list()) {
      const email = kind === "human" ? (await accounts.find(id))?.email : undefined;
      const details = [name, email, disabled && "(disabled)"].filter(Boolean).join("  ");
      console.log(`${id}  ${kind.padEnd(5)}  ${details}`);
    }
  },
  async disable() {
    const actor = await find();
    if (actor.kind === "agent") await actors.disableAgent(actor.id);
    else await accounts.disable(actor.id);
    console.log(`${actor.name} can no longer sign in. What they wrote stays.`);
  },
  async enable() {
    const actor = await find("human");
    await accounts.enable(actor.id);
    console.log(`${actor.name} can sign in again.`);
    const email = (await accounts.find(actor.id))?.email;
    if (email && !couldJoin(email)) console.log("They also have to be in MEMBERS.");
  },
  async "forget-secrets"() {
    const forgotten = await forgetUnreadableSecrets(db);
    console.log(
      forgotten
        ? `Forgot ${forgotten} secrets that could not be read. The server can start again.`
        : "Every secret can be read, so nothing was forgotten.",
    );
  },
  async "after-restore"() {
    await db.transaction(async (tx) => {
      await tx.delete(feedState);
      await tx.insert(feedState).values({});
    });
    console.log("Clients will load everything again on their next connection.");
  },
};

try {
  const run = command && Object.hasOwn(commands, command) ? commands[command] : undefined;
  if (!run) throw new Problem(USAGE);
  await run();
} catch (error) {
  // Refusals such as an address that is taken say so in their message.
  if (!(error instanceof Problem) && !(error instanceof Error && "getStatus" in error)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
