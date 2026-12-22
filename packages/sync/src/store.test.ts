import "fake-indexeddb/auto";
import type { Entity, PullResponse } from "@unite/contracts";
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
    data: { title, status: "inbox", projectId: null, assigneeId: null, dueOn: null, notes: "" },
  };
  return { epoch, reset: false, cursor, more: false, entities: [entity], actors: [] };
}

it("does not let a slow answer replace what another tab has pulled since", async () => {
  const [slowTab, fastTab] = [await Store.open("tabs"), await Store.open("tabs")];
  await slowTab.applyPull(null, page(1, "First"));
  const start = await slowTab.progress();

  expect(await fastTab.applyPull(start, page(3, "Newer"))).toBe(true);
  expect(await slowTab.applyPull(start, page(2, "Older"))).toBe(false);

  expect((await slowTab.read()).entities).toMatchObject([{ data: { title: "Newer" } }]);
  expect(await slowTab.progress()).toEqual({ epoch, cursor: 3 });
});
