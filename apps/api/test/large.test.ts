import { BODY_FRAGMENT, type PullResponse } from "@unite/contracts";
import { expect, it, vi } from "vitest";
import * as Y from "yjs";
import { Device, startWorkspace } from "./workspace.js";

it("sends large offline work in requests small enough for common proxies", async () => {
  const workspace = await startWorkspace();
  const device = await Device.start(workspace.url, await workspace.addMember("human", "Anna"));
  device.goOffline();
  const proposalId = await device.client.create("proposal", { title: "Long" });
  for (let index = 0; index < 30; index++) {
    const description = "ü".repeat(100_000);
    await device.client.create("line_item", { proposalId, title: `Long ${index}`, description });
  }
  device.goOnline();
  await vi.waitFor(() => expect(device.client.pendingCount).toBe(0), 15_000);

  const { rows } = await workspace.sql.query("select count(*)::int as items from line_item");
  expect(rows).toEqual([{ items: 30 }]);
  expect(device.largestRequest).toBeGreaterThan(500_000);
  expect(device.largestRequest).toBeLessThan(1_000_000);

  device.crash();
  await workspace.stop();
});

it("loads documents that together are too large for one answer", async () => {
  const workspace = await startWorkspace();
  const member = await workspace.addMember("human", "Anna");
  const writer = await Device.start(workspace.url, member);
  const ids: string[] = [];
  for (let index = 0; index < 5; index++) {
    const id = await writer.client.create("document", { title: `Long ${index}` });
    const body = await writer.client.openBody("document", id);
    body.doc.getXmlFragment(BODY_FRAGMENT).insert(0, [new Y.XmlText("x".repeat(1_500_000))]);
    body.close();
    ids.push(id);
  }
  await vi.waitFor(() => expect(writer.client.pendingCount).toBe(0), 15_000);

  const reader = await Device.start(workspace.url, member);
  expect(reader.client.loading).toEqual({ received: 0, interrupted: false });
  await vi.waitFor(() => expect(reader.client.list("document")).toHaveLength(5), 15_000);
  await vi.waitFor(() => expect(reader.client.loading).toBeUndefined(), 15_000);
  reader.goOffline();
  for (const id of ids) {
    const body = await reader.client.openBody("document", id);
    const text = body.doc.getXmlFragment(BODY_FRAGMENT).toString();
    expect(text.split("x").length).toBeGreaterThan(1_500_000);
  }

  writer.crash();
  reader.crash();
  await workspace.stop();
});

it("sends large answers compressed to those who understand it", async () => {
  const workspace = await startWorkspace();
  const member = await workspace.addMember("human", "Anna");
  const writer = await Device.start(workspace.url, member);
  const description = "Grüße ".repeat(10_000);
  const proposalId = await writer.client.create("proposal", { title: "Long" });
  const item = { proposalId, title: "Long", description };
  const id = await writer.client.create("line_item", item);
  await vi.waitFor(() => expect(writer.client.pendingCount).toBe(0), 15_000);

  const pull = async (encoding: string) => {
    const response = await fetch(`${workspace.url}/api/sync/pull`, {
      headers: { authorization: `Bearer ${member.token}`, "accept-encoding": encoding },
    });
    const page = (await response.json()) as PullResponse;
    const found = page.entities.find((entity) => entity.id === id);
    expect(found?.data).toMatchObject({ description });
    return response.headers;
  };
  const compressed = await pull("br, gzip");
  expect(compressed.get("content-encoding")).toBe("gzip");
  expect(Number(compressed.get("content-length"))).toBeLessThan(10_000);
  expect((await pull("identity")).get("content-encoding")).toBeNull();
  expect((await pull("gzip;q=0")).get("content-encoding")).toBeNull();

  writer.crash();
  await workspace.stop();
});
