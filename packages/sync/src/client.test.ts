import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SyncClient } from "./client.js";
import { Store } from "./store.js";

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
