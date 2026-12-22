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
