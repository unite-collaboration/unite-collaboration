import { parseArgs } from "node:util";
import "reflect-metadata";
import { ActorsService } from "./actors/actors.service.js";
import { connect, databaseUrl, migrateDatabase } from "./database/database.js";
import { feedState } from "./database/schema.js";

const USAGE = `Usage:
  add-human <name>    Add a person and print their access token
  add-agent <name>    Add an agent and print its access token
  after-restore       Run once after restoring a backup, so that clients load everything again`;

const { positionals } = parseArgs({ allowPositionals: true });
const [command, ...rest] = positionals.filter((argument) => argument !== "--");
const name = rest.join(" ").trim();

await migrateDatabase(databaseUrl());
const db = connect(databaseUrl());

if ((command === "add-human" || command === "add-agent") && name) {
  const kind = command === "add-human" ? "human" : "agent";
  const { actor, token } = await new ActorsService(db).create(kind, name);
  console.log(`Added ${actor.name}. This token is shown only once:\n\n${token}\n`);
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
