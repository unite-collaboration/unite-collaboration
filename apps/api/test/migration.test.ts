import { createHash, randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { expect, it } from "vitest";
import { AccessService } from "../src/accounts/access.service.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { connect, migrateDatabase } from "../src/database/database.js";

const SERVER = process.env.DATABASE_URL ?? "postgresql://unite:unite@127.0.0.1:5432/unite";
const MIGRATIONS = fileURLToPath(new URL("../migrations", import.meta.url));

it("lets everybody stay signed in who was before there were accounts", async () => {
  const admin = new pg.Client({ connectionString: SERVER });
  await admin.connect();
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`create database ${name}`);
  const url = new URL(SERVER);
  url.pathname = name;
  const before = await mkdtemp(join(tmpdir(), "unite-migrations-"));
  await cp(MIGRATIONS, before, { recursive: true });
  const journal = join(before, "meta/_journal.json");
  const { entries, ...rest } = JSON.parse(await readFile(journal, "utf8"));
  await writeFile(journal, JSON.stringify({ ...rest, entries: entries.slice(0, 10) }));

  const pool = new pg.Pool({ connectionString: url.href });
  await migrate(drizzle({ client: pool }), { migrationsFolder: before });
  const [anna, gone, claude] = [randomUUID(), randomUUID(), randomUUID()];
  const add = (id: string, kind: string, token: string, owner?: string, disabled?: Date) =>
    pool.query(
      "insert into actor (id, kind, name, token_hash, owner_id, disabled_at) values ($1, $2, $3, $4, $5, $6)",
      [id, kind, token, createHash("sha256").update(token).digest("hex"), owner, disabled],
    );
  await add(anna, "human", "unite_anna");
  await add(gone, "human", "unite_gone", undefined, new Date());
  await add(claude, "agent", "unite_claude", anna);
  const meeting = randomUUID();
  // Both at once: the database refuses one without the other.
  const client = await pool.connect();
  await client.query("begin");
  await client.query(
    "insert into entity (id, type, version, seq, created_by, updated_by, created_at, updated_at) values ($1, 'meeting', 1, 1, $2, $2, now(), now())",
    [meeting, anna],
  );
  await client.query("insert into meeting (id, title, location) values ($1, 'Kick-off', '')", [
    meeting,
  ]);
  await client.query("commit");
  client.release();
  await pool.end();

  await migrateDatabase(url.href);
  const db = connect(url.href);
  const access = new AccessService(db, new ActorsService(db));
  expect(await access.find("unite_anna")).toMatchObject({
    actor: { id: anna },
    sessionId: expect.any(String),
  });
  expect(await access.find("unite_claude")).toMatchObject({ actor: { id: claude } });
  expect(await access.find("unite_gone")).toBeUndefined();
  expect(await access.hasEnded("unite_gone")).toBe(true);
  expect((await db.$client.query("select status from meeting")).rows).toEqual([
    { status: "created" },
  ]);
  await db.$client.end();
  await admin.query(`drop database ${name} with (force)`);
  await admin.end();
  await rm(before, { recursive: true });
});

it("keeps people when passwords go, but signs nobody in again who was signed out", async () => {
  const admin = new pg.Client({ connectionString: SERVER });
  await admin.connect();
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`create database ${name}`);
  const url = new URL(SERVER);
  url.pathname = name;
  const before = await mkdtemp(join(tmpdir(), "unite-migrations-"));
  await cp(MIGRATIONS, before, { recursive: true });
  const journal = join(before, "meta/_journal.json");
  const { entries, ...rest } = JSON.parse(await readFile(journal, "utf8"));
  await writeFile(journal, JSON.stringify({ ...rest, entries: entries.slice(0, 12) }));
  const pool = new pg.Pool({ connectionString: url.href });
  await migrate(drizzle({ client: pool }), { migrationsFolder: before });
  const anna = randomUUID();
  await pool.query("insert into actor (id, kind, name) values ($1, 'human', 'Anna')", [anna]);
  await pool.query(
    "insert into account (actor_id, email, password_hash) values ($1, 'anna@example.org', 'x')",
    [anna],
  );
  for (const [token, signedOut] of [
    ["unites_here", null],
    ["unites_lost", new Date()],
  ] as const) {
    await pool.query(
      "insert into session (id, actor_id, token_hash, user_agent, signed_out_at) values ($1, $2, $3, '', $4)",
      [randomUUID(), anna, createHash("sha256").update(token).digest("hex"), signedOut],
    );
  }
  await pool.end();

  await migrateDatabase(url.href);
  const db = connect(url.href);
  const access = new AccessService(db, new ActorsService(db));
  expect(await access.find("unites_here")).toMatchObject({ actor: { id: anna } });
  expect(await access.find("unites_lost")).toBeUndefined();
  // Their device keeps its copy: nobody took it away.
  expect(await access.hasEnded("unites_lost")).toBe(false);
  expect((await db.$client.query("select email, google_id from account")).rows).toEqual([
    { email: "anna@example.org", google_id: null },
  ]);
  await db.$client.end();
  await admin.query(`drop database ${name} with (force)`);
  await admin.end();
  await rm(before, { recursive: true });
});
