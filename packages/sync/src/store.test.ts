import "fake-indexeddb/auto";
import type { Entity, PullResponse } from "@unite/contracts";
import { openDB } from "idb";
import { expect, it } from "vitest";
import { Store } from "./store.js";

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
