import { parseArgs } from "node:util";
import "reflect-metadata";
import { type Actor, emailSchema, personNameSchema } from "@unite/contracts";
import { AccessService } from "./accounts/access.service.js";
import { AccountsService } from "./accounts/accounts.service.js";
import { InvitationsService } from "./accounts/invitations.service.js";
import { Limiter } from "./accounts/limiter.js";
import { PasskeysService } from "./accounts/passkeys.service.js";
import { ActorsService } from "./actors/actors.service.js";
import { connect, databaseUrl, migrateDatabase } from "./database/database.js";
import { feedState } from "./database/schema.js";
import { linkTo } from "./mail/letters.js";
import { MailService } from "./mail/mail.service.js";
import { SyncService } from "./sync/sync.service.js";

const USAGE = `Usage:
  invite <email> <name>      Print a link with which a person can join
  set-email <email> <name>   Change the address of a person. Whoever has no account yet gets a link for one
  reset-password <name>      Print a link with which a person can start over with a new passkey or password
  add-agent <name>           Add an agent and print its access token
  new-token <name>           Print a new access token for an agent. The old one stops working
  list                       List everyone, with their ids
  disable <name>             Take away the access of a person and their agent, or of an agent
  enable <name>              Let a person in again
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
const mail = new MailService();
const limiter = new Limiter();
const sync = new SyncService(db, actors);
const passkeys = new PasskeysService(db);
const accounts = new AccountsService(db, actors, access, mail, limiter, sync, passkeys);
const invitations = new InvitationsService(db, actors, access, mail, limiter, sync, passkeys);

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
  async invite() {
    const { email, person } = readAddress();
    const { token } = await invitations.prepare({ email, name: personNameSchema.parse(person) });
    console.log(`${person} can join with this link. It works once, for 7 days:\n`);
    console.log(`${linkTo("invitation", token)}\n`);
  },
  async "set-email"() {
    const { email, person } = readAddress();
    const actor = await find("human", person);
    if (actor.disabled) throw new Problem(`${actor.name} is disabled. Use \`enable\` first.`);
    if (await accounts.find(actor.id)) {
      await accounts.setEmail(actor.id, email);
      console.log(`${actor.name} now signs in with ${email}. Everything else stays the same.`);
      return;
    }
    const { token } = await invitations.prepare({ email, name: actor.name, actorId: actor.id });
    console.log(
      `${actor.name} can choose a passkey or password with this link. It works once, for 7 days:\n`,
    );
    console.log(`${linkTo("invitation", token)}\n`);
  },
  async "reset-password"() {
    const actor = await find("human");
    const token = await accounts.resetToken(actor.id);
    if (!token) throw new Problem(`${actor.name} is disabled, or has no account yet.`);
    console.log(
      `${actor.name} can start over here with a new passkey or password. The link works once, for one hour:\n`,
    );
    console.log(`${linkTo("resetPassword", token)}\n`);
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
