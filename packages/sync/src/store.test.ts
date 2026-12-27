import "fake-indexeddb/auto";
import type { Entity, PullResponse } from "@unite/contracts";
import { openDB } from "idb";
import { expect, it, vi } from "vitest";
import { Store } from "./store.js";

const originalPut = IDBObjectStore.prototype.put;
const originalRead = Blob.prototype.arrayBuffer;
const epoch = crypto.randomUUID();
const actor = crypto.randomUUID();

function page(cursor: number, title: string): PullResponse {
  const entity: Entity<"task"> = {
    id: "00000000-0000-4000-8000-000000000001",
    type: "task",
    version: cursor,
    createdBy: actor,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedBy: actor,
    updatedAt: "2026-01-01T00:00:00.000Z",
    deleted: false,
    data: {
      title,
      status: "inbox",
      parentId: null,
      projectId: null,
      aboutId: null,
      waitingFor: "",
      rhythm: null,
      previousId: null,
      closedAt: null,
      assigneeId: null,
      dueOn: null,
      position: "a0",
    },
  };
  return {
    epoch,
    reset: false,
    cursor,
    more: false,
    entities: [entity],
    erased: [],
    edits: [],
    actors: [],
  };
}

it("loads everything again after an update that added texts", async () => {
  // What the first version of the app left behind. It skipped texts without noticing.
  const old = await openDB("old", 1, {
    upgrade(database) {
      database.createObjectStore("entities", { keyPath: "id" });
      database.createObjectStore("queue", { autoIncrement: true });
      database.createObjectStore("rejected", { keyPath: "mutation.id" });
      database.createObjectStore("state");
    },
  });
  await old.put("state", { progress: { epoch, cursor: 9 }, actors: [] }, "state");
  await old.put("queue", { id: "waiting" });
  old.close();

  const store = await Store.open("old");
  expect(await store.progress()).toBeNull();
  expect((await store.read()).queue).toMatchObject([{ mutation: { id: "waiting" } }]);
});

it("does not let a slow answer replace what another tab has pulled since", async () => {
  const [slowTab, fastTab] = [await Store.open("tabs"), await Store.open("tabs")];
  await slowTab.applyPull(null, page(1, "First"));
  const start = await slowTab.progress();

  expect(await fastTab.applyPull(start, page(3, "Newer"))).toBe(true);
  expect(await slowTab.applyPull(start, page(2, "Older"))).toBe(false);

  expect((await slowTab.read()).entities).toMatchObject([{ data: { title: "Newer" } }]);
  expect(await slowTab.progress()).toEqual({ epoch, cursor: 3 });
});

it("makes room by removing what was not used for longest, but never the only copy", async () => {
  const store = await Store.open("trim");
  const add = (key: string, usedAt: number, uploaded: boolean) =>
    store.putFile({ key, blob: new Blob(["x"]), size: 10, uploaded, usedAt });
  await add("only copy", 1, false);
  await add("old", 2, true);
  await add("recent", 3, true);
  const kept = async () => (await store.listFiles()).map(({ key }) => key).sort();
  await store.trimFiles(20);
  expect(await kept()).toEqual(["only copy", "recent"]);
  await store.trimFiles(0);
  expect(await kept()).toEqual(["only copy"]);
  store.close();
});

it("never stores again what came out of the database, which breaks it in Safari", async () => {
  const store = await Store.open("blobs");
  const add = (key: string, usedAt: number, uploaded: boolean) =>
    store.putFile({ key, blob: new Blob(["x"]), size: 1, uploaded, usedAt });
  await add("old", 1, true);
  await add("only copy", Date.now(), false);

  const stored: unknown[] = [];
  const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
    this: IDBObjectStore,
    ...[value, key]
  ) {
    stored.push((value as { blob: Blob }).blob);
    return originalPut.call(this, value, key);
  });
  const read: Blob[] = [];
  const arrayBuffer = vi.spyOn(Blob.prototype, "arrayBuffer").mockImplementation(function (
    this: Blob,
  ) {
    read.push(this);
    return originalRead.call(this);
  });
  expect(await (await store.readFile("old"))?.blob.text()).toBe("x");
  await store.markUploaded("only copy");
  expect(stored).toHaveLength(2);
  expect(stored.filter((blob) => read.includes(blob as Blob))).toEqual([]);
  // Once a day is enough.
  await store.readFile("old");
  expect(stored).toHaveLength(2);
  put.mockRestore();
  arrayBuffer.mockRestore();
  expect((await store.listFiles()).every(({ uploaded }) => uploaded)).toBe(true);
  store.close();
});

it("forgets a copy that cannot be read any more, unless it is the only one", async () => {
  const store = await Store.open("broken");
  const blob = new Blob(["x"]);
  await store.putFile({ key: "copy", blob, size: 1, uploaded: true, usedAt: 1 });
  await store.putFile({ key: "only copy", blob, size: 1, uploaded: false, usedAt: 1 });
  const broken = vi.spyOn(Blob.prototype, "arrayBuffer").mockRejectedValue(new Error("Broken"));
  expect(await store.readFile("copy")).toBeUndefined();
  expect(await store.readFile("only copy")).toBeUndefined();
  broken.mockRestore();
  expect((await store.listFiles()).map(({ key }) => key)).toEqual(["only copy"]);
  store.close();
});
