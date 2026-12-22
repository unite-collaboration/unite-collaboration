import { parseArgs } from "node:util";
import "reflect-metadata";
import { ActorsService } from "./actors/actors.service.js";
import { connect, databaseUrl, migrateDatabase } from "./database/database.js";
import { feedState } from "./database/schema.js";

const USAGE = `Usage:
  add-human <name>    Add a person and print their access token
  add-agent <name>    Add an agent and print its access token
  list                List everyone, with their ids
  disable <name>      Take away the access of a person and their agent, or of an agent
  new-token <name>    Print a new access token. The old one stops working
  after-restore       Run once after restoring a backup, so that clients load everything again`;

const { positionals } = parseArgs({ allowPositionals: true });
const [command, ...rest] = positionals.filter((argument) => argument !== "--");
const name = rest.join(" ").trim();

await migrateDatabase(databaseUrl());
const db = connect(databaseUrl());
const actors = new ActorsService(db);

if ((command === "add-human" || command === "add-agent") && name) {
  const kind = command === "add-human" ? "human" : "agent";
  const { actor, token } = await actors.create(kind, name);
  console.log(`Added ${actor.name}. This token is shown only once:\n\n${token}\n`);
} else if (command === "list") {
  for (const { id, kind, name, disabled } of await actors.list()) {
    console.log(`${id}  ${kind.padEnd(5)}  ${name}${disabled ? "  (disabled)" : ""}`);
  }
} else if ((command === "disable" || command === "new-token") && name) {
  const found = (await actors.list()).filter((actor) => actor.name === name || actor.id === name);
  const [actor] = found;
  if (!actor || found.length > 1) {
    console.error(
      actor ? "Several have this name. Use the id from `list`." : "Nobody has this name.",
    );
    process.exitCode = 1;
  } else if (command === "disable") {
    await actors.disable(actor.id);
    console.log(`${actor.name} can no longer sign in. What they wrote stays.`);
  } else {
    const token = await actors.renewToken(actor.id);
    console.log(`New token for ${actor.name}, shown only once:\n\n${token}\n`);
  }
} else if (command === "after-restore") {
  await db.transaction(async (tx) => {
    await tx.delete(feedState);
    await tx.insert(feedState).values({});
  });
  console.log("Clients will load everything again on their next connection.");
} else {
  console.error(USAGE);
  process.exitCode = 1;
}

await db.$client.end();
