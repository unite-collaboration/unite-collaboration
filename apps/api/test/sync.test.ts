import { randomUUID } from "node:crypto";
import type { EntityVersion } from "@unite/contracts";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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
    await a.client.update("task", id, { status: "next" });
    expect(task(a, id)).toMatchObject({ pending: true, data: { status: "next", projectId } });

    a.goOnline();
    await eventually(() => expect(task(b, id)?.data).toMatchObject({ status: "next", projectId }));
    await eventually(() => expect(task(a, id)?.pending).toBe(false));
  });

  it("survives a crash and an offline restart", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const known = await sharedTask(a, b);
    a.goOffline();
    await a.client.update("task", known, { notes: "written offline" });
    const id = await a.client.create("task", { title: "New" });
    a.crash();
    await a.start();
    expect(task(a, known)?.data.notes).toBe("written offline");
    expect(task(a, id)).toBeDefined();

    a.goOnline();
    await eventually(() => {
      expect(task(b, known)?.data.notes).toBe("written offline");
      expect(task(b, id)).toBeDefined();
    });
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
    await b.client.update("task", id, { status: "waiting" });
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

  it("does not reset fields an update leaves out", async () => {
    const a = await device(anna);
    const id = await a.client.create("task", { title: "Keep", status: "someday", notes: "Notes" });
    await a.client.update("task", id, { title: "Kept" });
    await eventually(() => expect(a.client.pendingCount).toBe(0));
    expect((await history(id))[0]).toMatchObject({
      changes: [{ actorId: anna.actor.id, fields: ["title"] }],
      data: { title: "Kept", status: "someday", notes: "Notes" },
    });
  });

  it("restores earlier versions and deleted records", async () => {
    const [a, b] = [await device(anna), await device(ben)];
    const id = await sharedTask(a, b, "First");
    await a.client.update("task", id, { title: "Second", status: "done" });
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

  it("requires a valid token", async () => {
    for (const authorization of ["", "Bearer unite_wrong"]) {
      const response = await fetch(`${workspace.url}/api/sync/pull`, {
        headers: { authorization },
      });
      expect(response.status).toBe(401);
    }
  });

  it("signs browsers in with a cookie scripts cannot read", async () => {
    const response = await fetch(`${workspace.url}/api/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: anna.token }),
    });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
    const session = await fetch(`${workspace.url}/api/session`, {
      headers: { cookie: cookie.split(";")[0] ?? "" },
    });
    expect(await session.json()).toEqual(anna.actor);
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
      else await actor.client.update("task", target.id, { notes: `Notes ${step}` });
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
        `select id, version, title, notes from entity join task using (id)
         where deleted_at is null order by id`,
      );
      for (const each of all) {
        expect(each.client.pendingCount).toBe(0);
        const seen = state(each).map(({ id, version, data }) => ({
          id,
          version,
          title: data.title,
          notes: data.notes,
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
