import { createHash, randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { expect, it, vi } from "vitest";
import { AccessService } from "../src/accounts/access.service.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { connect, migrateDatabase } from "../src/database/database.js";
import { toBlocks, toMarkdown } from "../src/documents/body-editor.js";
import { FormerNotesService } from "../src/documents/former-notes.service.js";
import { currentBody } from "../src/sync/bodies.js";
import { SyncService } from "../src/sync/sync.service.js";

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

it("turns the notes of a record into its text, also in the trash", async () => {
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
  await writeFile(journal, JSON.stringify({ ...rest, entries: entries.slice(0, 13) }));
  const pool = new pg.Pool({ connectionString: url.href });
  await migrate(drizzle({ client: pool }), { migrationsFolder: before });
  const [anna, task, company, silent] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await pool.query("insert into actor (id, kind, name) values ($1, 'human', 'Anna')", [anna]);
  const client = await pool.connect();
  await client.query("begin");
  const add = (id: string, type: string, seq: number, deletedAt?: Date) =>
    client.query(
      "insert into entity (id, type, version, seq, created_by, updated_by, created_at, updated_at, deleted_at) values ($1, $2, 1, $3, $4, $4, '2026-01-01', '2026-01-01', $5)",
      [id, type, seq, anna, deletedAt],
    );
  await add(task, "task", 1);
  await add(company, "company", 2, new Date());
  await add(silent, "task", 3);
  for (const [id, title, notes] of [
    [task, "Call", "First line\nSecond line\n\n- one\n- two"],
    [silent, "Nothing to say", ""],
  ]) {
    await client.query(
      "insert into task (id, title, status, notes, position) values ($1, $2, 'inbox', $3, 'a0')",
      [id, title, notes],
    );
  }
  await client.query(
    "insert into company (id, name, kind, website, email, phone, address, vat_id, notes) values ($1, 'Gone', 'other', '', '', '', '', '', 'Still here')",
    [company],
  );
  await client.query("commit");
  client.release();
  await pool.end();

  await migrateDatabase(url.href);
  const db = connect(url.href);
  const notes = new FormerNotesService(db, new SyncService(db, new ActorsService(db)));
  notes.onApplicationBootstrap();
  await vi.waitFor(async () => {
    expect((await db.$client.query("select from former_note")).rows).toHaveLength(0);
  }, 10_000);
  await notes.onApplicationShutdown();
  const textOf = async (id: string) =>
    (await toMarkdown(toBlocks(await db.transaction((tx) => currentBody(tx, id))))).trim();
  expect(await textOf(task)).toMatch(/^First line\\?\s*\nSecond line\n\n[*-]\s+one\n[*-]\s+two$/);
  expect(await textOf(company)).toBe("Still here");
  expect(await textOf(silent)).toBe("");
  // Nobody has worked on it, so it stays where it is.
  const { rows } = await db.$client.query(
    "select version, deleted_at is not null as gone from entity where id = $1 and updated_at = '2026-01-01'",
    [company],
  );
  expect(rows).toEqual([{ version: 1, gone: true }]);
  await db.$client.end();
  await admin.query(`drop database ${name} with (force)`);
  await admin.end();
  await rm(before, { recursive: true });
});

it("turns decisions into documents of their meeting, and keeps the role of whoever has a say", async () => {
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
  await writeFile(journal, JSON.stringify({ ...rest, entries: entries.slice(0, 19) }));
  const pool = new pg.Pool({ connectionString: url.href });
  await migrate(drizzle({ client: pool }), { migrationsFolder: before });
  const [anna, meeting, decision, comment] = Array.from({ length: 4 }, () => randomUUID());
  const [opportunity, contact, say] = Array.from({ length: 3 }, () => randomUUID());
  await pool.query("insert into actor (id, kind, name) values ($1, 'human', 'Anna')", [anna]);
  const client = await pool.connect();
  await client.query("begin");
  const all = [
    [meeting, "meeting"],
    [decision, "decision"],
    [comment, "comment"],
    [opportunity, "opportunity"],
    [contact, "contact"],
    [say, "opportunity_contact"],
  ];
  for (const [index, [id, type]] of all.entries()) {
    await client.query(
      "insert into entity (id, type, version, seq, created_by, updated_by, created_at, updated_at) values ($1, $2, 1, $3, $4, $4, now(), now())",
      [id, type, index + 1, anna],
    );
  }
  const values = [
    [`insert into meeting (id, title, location) values ($1, 'Weekly', '')`, [meeting]],
    [
      `insert into decision (id, statement, status, decided_on, meeting_id) values ($1, $2, 'decided', '2026-01-01', $3)`,
      [decision, "Blue. ".repeat(150), meeting],
    ],
    [
      `insert into comment (id, target_id, body, mentions, quote) values ($1, $2, 'Why?', '[]', '')`,
      [comment, decision],
    ],
    [`insert into opportunity (id, name, stage) values ($1, 'Large', 'lead')`, [opportunity]],
    [
      `insert into contact (id, name, role, email, phone) values ($1, 'Mia', '', '', '')`,
      [contact],
    ],
    [
      `insert into opportunity_contact (id, opportunity_id, contact_id, role, note) values ($1, $2, $3, 'decider', '')`,
      [say, opportunity, contact],
    ],
  ] as const;
  for (const [text, given] of values) await client.query(text, [...given]);
  await client.query("commit");
  client.release();
  await pool.end();

  await migrateDatabase(url.href);
  const db = connect(url.href);
  const { rows } = await db.$client.query(
    "select type, about_id, char_length(title) as length from entity join document using (id)",
  );
  expect(rows).toEqual([{ type: "document", about_id: meeting, length: 500 }]);
  expect((await db.$client.query("select target_id from comment")).rows).toEqual([
    { target_id: decision },
  ]);
  expect((await db.$client.query("select roles::text from opportunity_contact")).rows).toEqual([
    { roles: "{decider}" },
  ]);
  await db.$client.end();
  await admin.query(`drop database ${name} with (force)`);
  await admin.end();
  await rm(before, { recursive: true });
});
