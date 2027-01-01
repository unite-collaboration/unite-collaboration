import type { EntityDataByType, SentVersion } from "@unite/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { dayOf } from "../src/sync/invoices.js";
import { publishExample } from "./template-files.js";
import { Device, haveSettled, type Member, startWorkspace, write } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let a: Device;
const today = dayOf(new Date());

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  a = await Device.start(workspace.url, anna);
});

afterAll(async () => {
  a.crash();
  await workspace.stop();
});

const settle = () => haveSettled(workspace, [a]);
async function stateOf(id: string) {
  await settle();
  const { status, version, sentOn } = (a.client.get(id) as { data: EntityDataByType["proposal"] })
    .data;
  return { status, version, sentOn };
}
const read = (path: string) =>
  fetch(`${workspace.url}/api/proposals/${path}`, {
    headers: { authorization: `Bearer ${anna.token}` },
  });
const versionsOf = async (id: string) =>
  ((await (await read(`${id}/versions`)).json()) as SentVersion[]).map(({ version }) => version);

async function offer(data: object = {}) {
  const id = await a.client.create("proposal", { title: "Website", ...data });
  const itemId = await a.client.create("line_item", {
    proposalId: id,
    title: "Design",
    unitPrice: 100_000,
  });
  return { id, itemId };
}
const send = (id: string) => a.client.update("proposal", id, { status: "sent" });

it("counts up once when something changes after a proposal was sent, until it is sent again", async () => {
  const { id, itemId } = await offer();
  await a.client.update("line_item", itemId, { quantity: 2 });
  expect(await stateOf(id)).toEqual({ status: "draft", version: "1.0", sentOn: null });
  expect(await versionsOf(id)).toEqual([]);

  await send(id);
  expect(await stateOf(id)).toEqual({ status: "sent", version: "1.0", sentOn: today });
  await a.client.update("line_item", itemId, { unitPrice: 90_000 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  await a.client.update("proposal", id, { discount: 5 });
  await a.client.create("line_item", { proposalId: id, title: "Training", unitPrice: 5_000 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });

  await send(id);
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.1" });
  await a.client.delete("line_item", itemId);
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.2" });
  expect(await versionsOf(id)).toEqual(["1.0", "1.1"]);

  const first = await read(`${id}/pdf?sent=1`);
  expect(decodeURIComponent(first.headers.get("content-disposition") ?? "")).not.toContain(
    "Version",
  );
  const second = await read(`${id}/pdf?sent=2`);
  expect(decodeURIComponent(second.headers.get("content-disposition") ?? "")).toContain(
    "Version 1.1 Website.pdf",
  );
  expect((await read(`${id}/pdf?sent=3`)).status).toBe(404);
  expect((await read(`${id}/pages?sent=1`)).status).toBe(200);
});

it("is the version that was sent again when the change is taken back", async () => {
  const { id, itemId } = await offer();
  await send(id);
  await settle();
  await a.client.update("line_item", itemId, { unitPrice: 1 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  await a.client.update("line_item", itemId, { unitPrice: 100_000 });
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.0" });
});

it("notices a change of the text, but not of who follows up on it", async () => {
  const { id } = await offer();
  await write(a.client, "proposal", id, "What it is about");
  await send(id);
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.0" });
  const projectId = await a.client.create("project", { name: "Website" });
  await a.client.update("proposal", id, { projectId });
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.0" });
  await write(a.client, "proposal", id, "One more thing");
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
});

it("keeps what was accepted, and corrects nobody after that", async () => {
  const { id, itemId } = await offer();
  await send(id);
  await settle();
  await a.client.update("line_item", itemId, { unitPrice: 80_000 });
  await settle();
  await a.client.update("proposal", id, { status: "accepted" });
  expect(await stateOf(id)).toMatchObject({ status: "accepted", version: "1.1" });
  await a.client.update("line_item", itemId, { description: "Two rounds" });
  expect(await stateOf(id)).toMatchObject({ status: "accepted", version: "1.1" });
  expect(await versionsOf(id)).toEqual(["1.0", "1.1"]);
});

it("knows what was sent before there were versions", async () => {
  const { id, itemId } = await offer();
  await send(id);
  await settle();
  await workspace.sql.query("delete from proposal_version");
  await a.client.update("line_item", itemId, { unitPrice: 1 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  expect(await versionsOf(id)).toEqual(["1.0"]);
});

it("cannot be revised before it was sent", async () => {
  const { id } = await offer();
  await a.client.update("proposal", id, { status: "revised" });
  expect(await stateOf(id)).toMatchObject({ status: "draft", version: "1.0" });
});

it("lets people choose the version, and never counts on from there by itself", async () => {
  const { id, itemId } = await offer();
  await a.client.update("proposal", id, { version: "0.9" });
  expect(await stateOf(id)).toMatchObject({ status: "draft", version: "0.9" });
  await a.client.update("proposal", id, { version: "" });
  expect(await stateOf(id)).toMatchObject({ version: "0.9" });
  await a.client.update("proposal", id, { version: "1.0" });
  await send(id);
  await settle();

  await a.client.update("line_item", itemId, { unitPrice: 1 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  await a.client.update("proposal", id, { version: "1.0" });
  await a.client.update("line_item", itemId, { unitPrice: 2 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.0" });
  await send(id);
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.0" });
  expect(await versionsOf(id)).toEqual(["1.0", "1.0"]);

  await a.client.update("line_item", itemId, { unitPrice: 3 });
  await a.client.update("proposal", id, { version: "2.0" });
  await a.client.update("line_item", itemId, { unitPrice: 4 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "2.0" });
  await send(id);
  await settle();
  await a.client.update("line_item", itemId, { unitPrice: 5 });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "2.1" });
});

it("has to be sent again under another version, until that is taken back", async () => {
  const { id } = await offer();
  await send(id);
  await settle();
  await a.client.update("proposal", id, { version: "1.1" });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  await a.client.update("proposal", id, { projectId: null, sentOn: "2026-01-02" });
  expect(await stateOf(id)).toMatchObject({ status: "revised", version: "1.1" });
  await a.client.update("proposal", id, { version: "1.0" });
  expect(await stateOf(id)).toMatchObject({ status: "sent", version: "1.0" });
});

it("keeps for each version which asset was its PDF, however many others there are", async () => {
  const { id } = await offer();
  await settle();
  const post = async (path: string, body?: object) => {
    const answer = await fetch(`${workspace.url}/api/${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    return answer.json();
  };
  const templateId = await publishExample(workspace, anna.actor, "feuilleton", "proposal");
  await a.client.requestSync();
  const make = async (title: string) => {
    const config = await post(`templates/${templateId}/start`, { aboutId: id });
    return a.client.create("asset", { title, templateId, aboutId: id, config });
  };
  const pdf = async (query = "") =>
    Buffer.from(await (await read(`${id}/pdf${query}`)).arrayBuffer());
  const usual = await pdf();
  const layoutId = await make("Magazine");
  await make("Another one");
  await settle();
  expect(usual.equals(await pdf())).toBe(true);

  await a.client.update("proposal", id, { layoutId });
  await settle();
  const magazine = await pdf();
  expect(usual.equals(magazine)).toBe(false);
  await send(id);
  await settle();
  await a.client.delete("asset", layoutId);
  await settle();
  expect((await pdf("?sent=1")).equals(magazine)).toBe(true);
  await a.client.restore("asset", layoutId, 1);
  await settle();
  expect(a.client.get(id)?.data).toMatchObject({ layoutId });

  // Both point to each other, and still each can go.
  await a.client.delete("asset", layoutId);
  await a.client.erase("asset", layoutId);
  await settle();
  expect(a.client.get(id)?.data).toMatchObject({ layoutId: null });
  await a.client.delete("proposal", id);
  await a.client.erase("proposal", id);
  await settle();
  expect(a.client.get(id)).toBeUndefined();
  expect(a.client.rejected).toEqual([]);
}, 30_000);
