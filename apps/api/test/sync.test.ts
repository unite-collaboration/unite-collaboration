import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EntityVersion } from "@unite/contracts";
import type pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AccessService } from "../src/accounts/access.service.js";
import { AccountsService } from "../src/accounts/accounts.service.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { connect } from "../src/database/database.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
const devices: Device[] = [];

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
});

afterEach(() => {
  for (const device of devices.splice(0)) device.crash();
});

afterAll(() => workspace.stop());

async function device(member: Member) {
  const started = await Device.start(workspace.url, member);
  devices.push(started);
  return started;
}

const eventually = (check: () => unknown, timeout = 10_000) =>
  vi.waitFor(check, { timeout, interval: 20 });

const task = (from: Device, id: string) => {
  const entity = from.client.get(id);
  return entity?.type === "task"
    ? (entity as ReturnType<typeof from.client.list<"task">>[0])
    : undefined;
};

async function history(id: string): Promise<EntityVersion[]> {
  const headers = { authorization: `Bearer ${anna.token}` };
  return (await fetch(`${workspace.url}/api/entities/${id}/history`, { headers })).json();
}

/** A task both devices have. */
async function sharedTask(a: Device, b: Device, title = "Shared") {
  const id = await a.client.create("task", { title });
  await eventually(() => {
    expect(task(b, id)).toBeDefined();
    expect(a.client.pendingCount).toBe(0);
  });
  return id;
}

describe("offline work", () => {
  it("is visible at once and reaches others after reconnecting", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    a.goOffline();
    const projectId = await a.client.create("project", { name: "Website" });
    const id = await a.client.create("task", { title: "Draft", projectId });
    await a.client.update("task", id, { status: "next", assigneeId: anna.actor.id });
    expect(task(a, id)).toMatchObject({ pending: true, data: { status: "next", projectId } });

    a.goOnline();
    await eventually(() => expect(task(b, id)?.data).toMatchObject({ status: "next", projectId }));
    await eventually(() => expect(task(a, id)?.pending).toBe(false));
  });

  it("survives a crash and an offline restart", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const known = await sharedTask(a, b);
    a.goOffline();
    await a.client.update("task", known, { dueOn: "2030-01-01" });
    const id = await a.client.create("task", { title: "New" });
    a.crash();
    await a.start();
    expect(task(a, known)?.data.dueOn).toBe("2030-01-01");
    expect(task(a, id)).toBeDefined();

    a.goOnline();
    await eventually(() => {
      expect(task(b, known)?.data.dueOn).toBe("2030-01-01");
      expect(task(b, id)).toBeDefined();
    });
  });

  it("opens without loading once the device has everything", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const known = await sharedTask(a, b);
    await eventually(() => expect(b.client.loading).toBeUndefined());
    b.goOffline();
    b.crash();
    await b.start();
    expect(b.client.loading).toBeUndefined();
    expect(task(b, known)).toBeDefined();
  });

  it("is applied once when the server's answer gets lost", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b);
    a.loseNextResponse();
    await a.client.update("task", id, { title: "Once" });
    await eventually(() => expect(a.isOffline).toBe(true));
    // Someone else changes the same field before the retry. The retry must not undo that.
    await eventually(() => expect(task(b, id)?.data.title).toBe("Once"));
    await b.client.update("task", id, { title: "Twice" });
    await eventually(() => expect(b.client.pendingCount).toBe(0));

    a.goOnline();
    await eventually(() => {
      expect(a.client.pendingCount).toBe(0);
      expect(task(a, id)?.data.title).toBe("Twice");
    });
    expect(await history(id)).toHaveLength(3);
  });
});

describe("own changes", () => {
  it("never flicker back to the old value while they are being sent", async () => {
    const a = await device(anna);
    const id = await a.client.create("task", { title: "Old" });
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    await a.client.update("task", id, { title: "New" });
    const seen = new Set<string | undefined>();
    a.client.subscribe(() => seen.add(task(a, id)?.data.title));
    await eventually(() => expect(task(a, id)?.pending).toBe(false));
    expect([...seen]).toEqual(["New"]);
  });
});

describe("conflicts", () => {
  it("keeps changes to different fields", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b);
    a.goOffline();
    b.goOffline();
    await a.client.update("task", id, { title: "From Anna" });
    await b.client.update("task", id, { status: "waiting", assigneeId: anna.actor.id });
    a.goOnline();
    b.goOnline();
    for (const each of [a, b]) {
      await eventually(() =>
        expect(task(each, id)?.data).toMatchObject({ title: "From Anna", status: "waiting" }),
      );
    }
  });

  it("lets the last arriving change to a field win, and keeps the other in the history", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b);
    a.goOffline();
    await a.client.update("task", id, { title: "Anna" });
    await b.client.update("task", id, { title: "Ben" });
    await eventually(() => expect(b.client.pendingCount).toBe(0));
    a.goOnline();
    for (const each of [a, b])
      await eventually(() => expect(task(each, id)?.data.title).toBe("Anna"));
    const versions = await history(id);
    expect(
      versions.map(({ version, changes, data }) => [version, changes[0]?.actorId, data]),
    ).toMatchObject([
      [3, anna.actor.id, { title: "Anna" }],
      [2, ben.actor.id, { title: "Ben" }],
      [1, anna.actor.id, { title: "Shared" }],
    ]);
  });

  it("reports a change to a record someone else deleted", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b);
    b.goOffline();
    await b.client.update("task", id, { title: "Too late" });
    await a.client.delete("task", id);
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    b.goOnline();
    await eventually(() => expect(b.client.rejected).toHaveLength(1));
    expect(b.client.rejected[0]).toMatchObject({ reason: "The record was deleted" });
    expect(task(b, id)).toBeUndefined();
    await b.client.dismissRejected(b.client.rejected[0]?.mutation.id ?? "");
    expect(b.client.rejected).toHaveLength(0);
  });
});

describe("server", () => {
  const push = (mutations: object[]) =>
    fetch(`${workspace.url}/api/sync/push`, {
      method: "POST",
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      body: JSON.stringify({ mutations }),
    });

  it("rejects invalid mutations without holding up the others", async () => {
    const [bad, orphan, good] = [randomUUID(), randomUUID(), randomUUID()];
    const create = (id: string, data: object) => ({
      id: randomUUID(),
      op: "create",
      type: "task",
      entityId: id,
      data,
    });
    const response = await push([
      create(bad, { title: " " }),
      create(orphan, { title: "Orphan", projectId: randomUUID() }),
      create(good, { title: "Good" }),
    ]);
    const { results } = await response.json();
    expect(results.map((result: { status: string }) => result.status)).toEqual([
      "rejected",
      "rejected",
      "applied",
    ]);
    expect(await history(orphan)).toHaveLength(0);
    expect(await history(good)).toHaveLength(1);
  });

  it("never gets stuck on something the database cannot store", async () => {
    const create = (type: string, data: object, entityId = randomUUID()) => ({
      id: randomUUID(),
      op: "create",
      type,
      entityId,
      data,
    });
    const [zero, emoji] = [randomUUID(), randomUUID()];
    const response = await push([
      create("task", { title: "Zero\u0000 byte" }, zero),
      create("task", { title: "Half \ud83d and whole 😀" }, emoji),
      create("task", { title: "Year", dueOn: "0000-01-01" }),
      create("meeting", { title: "Moment", startsAt: "0000-01-01T00:00:00Z" }),
      create("meeting", { title: "Moment", startsAt: "9999-12-31T23:59:59-05:00" }),
      create("task", { title: "Behind" }),
    ]);
    const { results } = await response.json();
    expect(results.map((result: { status: string }) => result.status)).toEqual([
      "applied",
      "applied",
      "rejected",
      "rejected",
      "rejected",
      "applied",
    ]);
    expect((await history(zero))[0]?.data).toMatchObject({ title: "Zero byte" });
    expect((await history(emoji))[0]?.data).toMatchObject({ title: "Half  and whole 😀" });
  });

  it("refuses what only the database notices, instead of trying for ever", async () => {
    await workspace.sql.query("alter table task add constraint odd check (title <> 'Odd')");
    const create = (title: string) => ({
      id: randomUUID(),
      op: "create",
      type: "task",
      entityId: randomUUID(),
      data: { title },
    });
    const { results } = await (await push([create("Odd"), create("Even")])).json();
    expect(results).toMatchObject([
      { status: "rejected", reason: "This cannot be stored" },
      { status: "applied" },
    ]);
    await workspace.sql.query("alter table task drop constraint odd");
  });

  it("restores what an older version of unite has written", async () => {
    const a = await device(anna);
    const id = await a.client.create("task", { title: "Old", dueOn: "2026-01-01" });
    await a.client.delete("task", id);
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    // Back then there was a list that is gone, a field that is gone, and one that did not exist yet.
    await workspace.sql.query(
      `update entity_version set data = data - 'dueOn' || '{"status": "backlog", "gone": 1}'
       where entity_id = $1 and version = 1`,
      [id],
    );
    await a.client.restore("task", id, 1);
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    expect(a.client.rejected).toEqual([]);
    const [latest] = await history(id);
    expect(latest?.data).toEqual(a.client.get(id)?.data);
    expect(latest?.data).toMatchObject({ title: "Old", status: "inbox", dueOn: "2026-01-01" });
    expect(latest?.data).not.toHaveProperty("gone");
  });

  it("does not reset fields an update leaves out", async () => {
    const a = await device(anna);
    const id = await a.client.create("task", {
      title: "Keep",
      status: "someday",
      assigneeId: anna.actor.id,
      dueOn: "2030-01-01",
    });
    await a.client.update("task", id, { title: "Kept" });
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    expect((await history(id))[0]).toMatchObject({
      changes: [{ actorId: anna.actor.id, fields: ["title"] }],
      data: { title: "Kept", status: "someday", dueOn: "2030-01-01" },
    });
  });

  it("restores earlier versions and deleted records", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b, "First");
    await a.client.update("task", id, {
      title: "Second",
      status: "done",
      assigneeId: anna.actor.id,
    });
    await a.client.delete("task", id);
    await eventually(() => expect(task(b, id)).toBeUndefined());
    await a.client.restore("task", id, 1);
    for (const each of [a, b]) {
      await eventually(() =>
        expect(task(each, id)?.data).toMatchObject({ title: "First", status: "inbox" }),
      );
    }
    expect((await history(id)).map((version) => version.operation)).toEqual([
      "restore",
      "delete",
      "update",
      "create",
    ]);
  });

  it("makes clients start over after a backup was restored", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b);
    a.goOffline();
    // What a restored backup looks like: this record never existed, and the epoch is new.
    // One query, so that the search cannot index the record again in between.
    await workspace.sql.query(`
      lock table passage, search_state;
      delete from passage where entity_id = '${id}';
      delete from search_state where entity_id = '${id}';
      delete from task where id = '${id}';
      delete from entity_version where entity_id = '${id}';
      delete from entity where id = '${id}';
      update feed_state set epoch = gen_random_uuid();
    `);
    a.goOnline();
    await eventually(() => expect(task(a, id)).toBeUndefined());
  });

  it("goes on by itself after the database was away", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const name = new URL(process.env.DATABASE_URL as string).pathname.slice(1);
    const { admin } = workspace;
    const ids: string[] = [];
    for (let outage = 0; outage < 4; outage++) {
      for (let count = 0; count < 10; count++) {
        ids.push(await a.client.create("task", { title: `During outage ${outage}` }));
      }
      // Right in the middle of sending.
      await new Promise((resolve) => setTimeout(resolve, 20));
      await admin.query(`alter database ${name} with allow_connections false`);
      await admin.query(
        "select pg_terminate_backend(pid) from pg_stat_activity where datname = $1",
        [name],
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      await admin.query(`alter database ${name} with allow_connections true`);
    }
    await eventually(() => {
      expect(a.client.pendingCount).toBe(0);
      expect(ids.filter((id) => !task(b, id))).toEqual([]);
    }, 20_000);
    expect(a.client.rejected).toEqual([]);
    for (const id of ids) expect(await history(id)).toHaveLength(1);
  }, 40_000);

  it("does not run out of connections when they break", async () => {
    const db = connect(process.env.DATABASE_URL as string);
    const take = db.$client.connect.bind(db.$client) as () => Promise<pg.PoolClient>;
    const broken = vi.spyOn(db.$client, "connect").mockImplementation(async () => {
      const client = await take();
      const { processID } = client as unknown as { processID: number };
      await workspace.admin.query("select pg_terminate_backend($1)", [processID]);
      return client;
    });
    // More often than there are connections.
    for (let count = 0; count < 12; count++) {
      await expect(db.transaction((tx) => tx.execute("select 1"))).rejects.toThrow();
    }
    broken.mockRestore();
    expect((await db.transaction((tx) => tx.execute("select 1 as one"))).rows).toEqual([
      { one: 1 },
    ]);
    await db.$client.end();
  }, 10_000);

  it("takes away access at once, also from an open connection and the person's agent", async () => {
    const actors = workspace.app.get(ActorsService);
    const eva = await workspace.addMember("human", "Eva");
    const agent = await actors.createAgent("Claude", eva.actor.id);
    const device = await Device.start(workspace.url, eva);
    await eventually(() => expect(device.client.status).toBe("online"));
    await workspace.app.get(AccountsService).disable(eva.actor.id);
    const access = workspace.app.get(AccessService);
    for (const { token } of [eva, agent]) {
      expect(await access.find(token)).toBeUndefined();
      expect(await access.hasEnded(token)).toBe(true);
    }
    await eventually(() => expect(device.client.status).toBe("erased"));
  });

  it("removes the copy from devices of somebody whose access ended", async () => {
    const eva = await workspace.addMember("human", "Eva");
    const device = await Device.start(workspace.url, eva);
    await device.client.create("task", { title: "Confidential" });
    await eventually(() => expect(device.client.pendingCount).toBe(0));
    expect(await device.contents()).toContain("Confidential");
    const first = device.client;
    await device.start();

    device.goOffline();
    await workspace.app.get(AccountsService).disable(eva.actor.id);
    await device.client.create("task", { title: "Written offline" });
    device.goOnline();
    // Both tabs.
    await eventually(() => expect(device.client.status).toBe("erased"));
    await eventually(() => expect(first.status).toBe("erased"));
    expect(await device.databases()).toEqual([]);
  });

  it("stays erased when two tabs remove the copy at once", async () => {
    const eva = await workspace.addMember("human", "Eva");
    const device = await Device.start(workspace.url, eva);
    const first = device.client;
    await device.start();
    const storeOf = (client: typeof first) =>
      (client as unknown as { store: { erase(): Promise<void> } }).store;
    // Both have started. The other tab is faster, and this one fails after it has heard of it.
    const slower = vi.spyOn(storeOf(first), "erase").mockImplementation(async () => {
      await eventually(() => expect(first.status).toBe("erased"));
      throw new Error("The database is gone");
    });
    const erase = storeOf(device.client).erase.bind(storeOf(device.client));
    vi.spyOn(storeOf(device.client), "erase").mockImplementation(async () => {
      await eventually(() => expect(slower).toHaveBeenCalled());
      await erase();
    });
    await workspace.app.get(AccountsService).disable(eva.actor.id);
    await eventually(() => expect(first.status).toBe("erased"));
    await new Promise((done) => setTimeout(done, 100));
    expect(first.status).toBe("erased");
    expect(await device.databases()).toEqual([]);
  });

  it("keeps the copy when the session is only too old", async () => {
    const eva = await workspace.addMember("human", "Eva");
    const device = await Device.start(workspace.url, eva);
    devices.push(device);
    await eventually(() => expect(device.client.status).toBe("online"));
    device.goOffline();
    const id = await device.client.create("task", { title: "Written offline" });
    await workspace.sql.query(
      "update session set last_used_at = now() - interval '91 days' where actor_id = $1",
      [eva.actor.id],
    );
    device.goOnline();
    await eventually(() => expect(device.client.status).toBe("signed-out"));
    expect(task(device, id)).toBeDefined();
    expect(await device.client.unsent()).toEqual({ changes: 1, files: 0 });
  });

  it("lets the app load nothing from elsewhere that could run", async () => {
    const root = await mkdtemp(join(tmpdir(), "unite-web-"));
    await writeFile(join(root, "index.html"), "<!doctype html>");
    process.env.WEB_ROOT = root;
    const served = await startWorkspace();
    delete process.env.WEB_ROOT;
    const policy = (await fetch(served.url)).headers.get("content-security-policy");
    expect(policy).toContain("default-src 'self'");
    expect(policy).not.toContain("script-src");
    // Every page of the app is the same file, but what is missing is not a page.
    await writeFile(join(root, "logo.png"), "logo");
    const get = async (path: string) => {
      const response = await fetch(`${served.url}${path}`);
      return response.ok ? response.text() : response.status;
    };
    for (const page of ["/today", `/tasks/${randomUUID()}?panel=comments`, "/sign-in/expired"]) {
      expect(await get(page), page).toBe("<!doctype html>");
    }
    for (const path of ["/api/nothing", "/assets/old.js", "/missing.png", "/.well-known/x"]) {
      expect(await get(path), path).toBe(404);
    }
    await served.stop();
    await rm(root, { recursive: true });
  });

  it("requires a valid token", async () => {
    for (const authorization of ["", "Bearer unite_wrong"]) {
      const response = await fetch(`${workspace.url}/api/sync/pull`, {
        headers: { authorization },
      });
      expect(response.status).toBe(401);
    }
  });
});

describe("two tabs", () => {
  it("share one queue", async () => {
    const a = await device(anna);
    const b = await device(ben);
    a.goOffline();
    const first = a.client;
    await a.start();
    const second = a.client;
    const ids = [
      await first.create("task", { title: "Tab one" }),
      await second.create("task", { title: "Tab two" }),
    ];
    await eventually(() => {
      for (const id of ids) {
        expect(first.get(id)).toBeDefined();
        expect(second.get(id)).toBeDefined();
      }
    });
    a.goOnline();
    first.requestSync();
    await eventually(() => {
      for (const id of ids) expect(task(b, id)).toBeDefined();
    });
    for (const id of ids) expect(await history(id)).toHaveLength(1);
    first.close();
  });
});

describe("chaos", () => {
  /** A small deterministic generator, so that a failing seed can be repeated. */
  function random(seed: number) {
    let state = seed;
    return (limit: number) => {
      state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
      return Math.floor(state / 65_536) % limit;
    };
  }

  const seeds = process.env.CHAOS_SEEDS?.split(",").map(Number) ?? [1, 2, 3, 4, 5];

  it.each(seeds)("ends with the same state everywhere (seed %i)", async (seed) => {
    const all = [await device(anna), await device(ben), await device(anna)];
    const next = random(seed);
    const created = new Set<string>();

    for (let step = 0; step < 300; step++) {
      const actor = all[next(all.length)] as Device;
      const dice = next(100);
      const visible = actor.client.list("task").filter(({ id }) => created.has(id));
      const target = visible[next(Math.max(visible.length, 1))];
      if (dice < 8) actor.goOffline();
      else if (dice < 22) actor.goOnline();
      else if (dice < 27) !actor.isOffline && actor.loseNextResponse();
      else if (dice < 30) {
        actor.crash();
        await actor.start();
      } else if (dice < 50 || !target) {
        created.add(await actor.client.create("task", { title: `Task ${step}` }));
      } else if (dice < 57) await actor.client.delete("task", target.id);
      else if (dice < 78) await actor.client.update("task", target.id, { title: `Title ${step}` });
      else {
        const dueOn = `${2_000 + step}-01-01`;
        await actor.client.update("task", target.id, { dueOn });
      }
      if (dice % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 10));
    }

    for (const each of all) each.goOnline();
    const state = (from: Device) =>
      from.client
        .list("task")
        .map(({ id, version, data }) => ({ id, version, data }))
        .sort((one, other) => one.id.localeCompare(other.id));
    await eventually(async () => {
      const { rows } = await workspace.sql.query(
        `select id, version, title, due_on::text as "dueOn" from entity join task using (id)
         where deleted_at is null order by id`,
      );
      for (const each of all) {
        expect(each.client.pendingCount).toBe(0);
        const seen = state(each).map(({ id, version, data }) => ({
          id,
          version,
          title: data.title,
          dueOn: data.dueOn,
        }));
        expect(seen).toEqual(rows);
      }
    }, 18_000);

    const ids = [...created];
    const { rows: stored } = await workspace.sql.query("select id from entity where id = any($1)", [
      ids,
    ]);
    expect(stored).toHaveLength(created.size);
    // The history has no gaps, and its newest version is the current one.
    const { rows: broken } = await workspace.sql.query(
      `select e.id from entity e join entity_version v on v.entity_id = e.id
       group by e.id having count(*) <> e.version or max(v.version) <> e.version`,
    );
    expect(broken).toEqual([]);
  });
});
