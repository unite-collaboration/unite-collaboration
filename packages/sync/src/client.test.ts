import "fake-indexeddb/auto";
import type { EntityData } from "@unite/contracts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type LocalEntity, SyncClient } from "./client.js";
import { Store } from "./store.js";
import { UndoSteps, valuesToSet } from "./undo.js";

const options = {
  url: "http://unite.test",
  fetch: () => Promise.reject(new TypeError("offline")),
  openSocket: () => ({ close() {} }) as WebSocket,
};
let client: SyncClient;

beforeEach(async () => {
  client = await SyncClient.open({ ...options, actorId: crypto.randomUUID() });
});

afterEach(() => {
  client.close();
  vi.restoreAllMocks();
});

it("keeps showing what was written while the device was being read again", async () => {
  const rejected = crypto.randomUUID();
  const read = Store.prototype.read;
  let id = "";
  vi.spyOn(Store.prototype, "read").mockImplementationOnce(async function (this: Store) {
    const outdated = await read.call(this);
    id = await client.create("task", { title: "Written meanwhile" });
    return outdated;
  });
  await client.dismissRejected(rejected);
  expect(client.get(id)?.data).toMatchObject({ title: "Written meanwhile" });
  expect(client.pendingCount).toBe(1);
});

/** A server with one page for each number, which is how many entities it has. */
function serverWith(pages: number[]) {
  const epoch = crypto.randomUUID();
  const now = new Date().toISOString();
  const answers = pages.map((count, index) => ({
    epoch,
    reset: false,
    cursor: index + 1,
    more: index + 1 < pages.length,
    entities: Array.from({ length: count }, () => ({
      id: crypto.randomUUID(),
      type: "project",
      version: 1,
      deleted: false,
      createdAt: now,
      updatedAt: now,
      data: { name: "Website" },
    })),
    erased: [],
    edits: [],
    actors: [],
  }));
  const server = {
    /** How many pages it still answers before the connection breaks. */
    left: Number.POSITIVE_INFINITY,
    fetch: async (input: unknown) => {
      if (server.left-- <= 0) throw new TypeError("offline");
      const cursor = Number(new URL(String(input)).searchParams.get("cursor"));
      const nothing = { ...answers.at(-1), entities: [] };
      return Response.json(answers[cursor] ?? nothing);
    },
  };
  return server;
}

async function openWith(server: ReturnType<typeof serverWith>, actorId: string) {
  client.close();
  client = await SyncClient.open({ ...options, fetch: server.fetch as typeof fetch, actorId });
}

it("is loading until the last page is here, also after a restart in between", async () => {
  const [server, actorId] = [serverWith([2, 1, 0]), crypto.randomUUID()];
  server.left = 1;
  await openWith(server, actorId);
  expect(client.loading).toEqual({ received: 0, interrupted: false });
  await vi.waitFor(() => expect(client.loading).toEqual({ received: 2, interrupted: true }));

  server.left = 0;
  await openWith(server, actorId);
  expect(client.loading).toMatchObject({ received: 2 });

  server.left = Number.POSITIVE_INFINITY;
  client.requestSync();
  await vi.waitFor(() => expect(client.loading).toBeUndefined());
  expect(client.list("project")).toHaveLength(3);

  server.left = 0;
  await openWith(server, actorId);
  expect(client.loading).toBeUndefined();
});

it("says that the server cannot be reached for the first loading", async () => {
  await vi.waitFor(() => expect(client.loading).toEqual({ received: 0, interrupted: true }));
});

it("has loaded an empty workspace", async () => {
  await openWith(serverWith([0]), crypto.randomUUID());
  await vi.waitFor(() => expect(client.loading).toBeUndefined());
});

it("does not know whether somebody is signed in until the server has answered", async () => {
  let answer = (_: Response) => {};
  const fetch = () => new Promise<Response>((resolve) => (answer = resolve));
  client.close();
  client = await SyncClient.open({ ...options, fetch, actorId: crypto.randomUUID() });
  await vi.waitFor(() => expect(client.isChecking).toBe(true));
  // What is shown at the moment it is known must already be the right thing.
  const seen: string[] = [];
  client.subscribe(() => client.isChecking || seen.push(client.status));
  await new Promise((resolve) => setTimeout(resolve, 20));
  answer(new Response("{}", { status: 401 }));
  await vi.waitFor(() => expect(client.isChecking).toBe(false));
  expect(new Set(seen)).toEqual(new Set(["signed-out"]));
});

it("stays signed out when the connection breaks after that", async () => {
  let isBroken = false;
  const fetch = vi.fn(async () => {
    if (isBroken) throw new TypeError("offline");
    return new Response("{}", { status: 401 });
  });
  client.close();
  client = await SyncClient.open({ ...options, fetch, actorId: crypto.randomUUID() });
  await vi.waitFor(() => expect(client.status).toBe("signed-out"));
  isBroken = true;
  const before = fetch.mock.calls.length;
  await vi.waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(before), 3_000);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(client.status).toBe("signed-out");
});

it("no longer waits for an answer when the server cannot be reached", async () => {
  await vi.waitFor(() => expect(client.isChecking).toBe(false));
  expect(client.status).toBe("offline");
});

it("takes back several steps, but nothing that somebody else has changed since", async () => {
  const id = await client.create("task", { title: "Book the room" });
  const pause = () => vi.advanceTimersByTime(10_000);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const dataOf = () => client.get(id)?.data;
    pause();
    // Typing is one step.
    await client.update("task", id, { title: "Book a room" });
    await client.update("task", id, { title: "Book a big room" });
    pause();
    await client.update("task", id, { status: "done" });
    pause();
    await client.delete("task", id);
    expect(dataOf()).toBeUndefined();

    // The server has never seen it, so it has nothing to bring back.
    await client.undo();
    expect(dataOf()).toBeUndefined();
    const other = await client.create("project", { name: "Office" });
    pause();
    await client.update("project", other, { name: "New office" });
    pause();
    await client.update("project", other, { status: "done" });
    const project = () => client.get(other)?.data;
    await client.undo();
    expect(project()).toMatchObject({ name: "New office", status: "active" });
    await client.undo();
    expect(project()).toMatchObject({ name: "Office" });
    await client.redo();
    expect(project()).toMatchObject({ name: "New office" });
    await client.undo();
    await client.undo();
    expect(project()).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("takes back one field of an asset, and leaves what somebody else wrote in the others", async () => {
  const id = await client.create("asset", {
    title: "Deck",
    templateId: crypto.randomUUID(),
    config: { title: "One", slides: ["a"] },
  });
  const config = () => (client.get(id) as LocalEntity<"asset"> | undefined)?.data.config;
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.advanceTimersByTime(10_000);
    await client.update("asset", id, { config: { title: "Two" } });
    vi.advanceTimersByTime(10_000);
    await client.update("asset", id, { config: { slides: ["a", "b"], tone: "red" } });
    await client.undo();
    expect(config()).toEqual({ title: "Two", slides: ["a"] });
    await client.undo();
    expect(config()).toEqual({ title: "One", slides: ["a"] });
    await client.redo();
    await client.redo();
    expect(config()).toEqual({ title: "Two", slides: ["a", "b"], tone: "red" });
  } finally {
    vi.useRealTimers();
  }
});

it("sees typing as one step, and leaves alone what is different by now", () => {
  const steps = new UndoSteps();
  const typed = (before: string, after: string) =>
    ({
      op: "update",
      type: "task",
      entityId: "1",
      before: { title: before },
      after: { title: after },
    }) as const;
  steps.note(typed("", "A"), 10_000);
  steps.note(typed("A", "An"), 11_000);
  steps.note({ op: "delete", type: "task", entityId: "2" }, 30_000);
  steps.note({ op: "create", type: "comment", entityId: "3" }, 60_000);
  expect(steps.back()).toMatchObject([{ op: "delete" }]);
  expect(steps.back()).toMatchObject([{ before: { title: "" }, after: { title: "An" } }]);
  expect(steps.back()).toEqual([]);
  expect(steps.again()).toHaveLength(1);
  const data = { title: "Of somebody else", status: "done" } as unknown as EntityData;
  expect(valuesToSet(data, { title: "An" }, { title: "" })).toBeUndefined();
  expect(valuesToSet(data, { title: "An", status: "done" }, { title: "", status: "next" })).toEqual(
    { status: "next" },
  );
});
