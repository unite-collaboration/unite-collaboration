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

it("removes copies nobody needs, but never the only one", async () => {
  const store = await Store.open("copies");
  const blob = new Blob(["x"]);
  await store.putFile({ key: "content:only", blob, size: 1, uploaded: false });
  await store.putFile({ key: "content:needed", blob, size: 1, uploaded: true });
  await store.putFile({ key: "content:arrived", blob, size: 1, uploaded: true });
  // From a time when what was opened stayed on the device.
  await store.putFile({ key: "preview:arrived", blob, size: 1, uploaded: true });
  await store.forgetFiles((hash) => hash === "needed");
  const kept = (await store.listFiles()).map(({ key }) => key).sort();
  expect(kept).toEqual(["content:needed", "content:only"]);
  store.close();
});

it("never stores again what came out of the database, which breaks it in Safari", async () => {
  const store = await Store.open("blobs");
  await store.putFile({ key: "a", blob: new Blob(["x"]), size: 1, uploaded: false });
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
  expect(await (await store.readFile("a"))?.text()).toBe("x");
  await store.markUploaded("a");
  put.mockRestore();
  arrayBuffer.mockRestore();
  expect(stored).toHaveLength(1);
  expect(read).not.toContain(stored[0]);
  expect(await store.listFiles()).toMatchObject([{ uploaded: true }]);
  store.close();
});
