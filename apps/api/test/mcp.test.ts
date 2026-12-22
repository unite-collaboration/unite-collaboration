import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BODY_FRAGMENT, comparePositions, type Entity, type EntityVersion } from "@unite/contracts";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let agent: Member;
let anna: Member;
let screen: Device;
let mcp: Client;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  agent = await workspace.addMember("agent", "Claude");
  screen = await Device.start(workspace.url, anna);
  mcp = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${agent.token}` } },
  });
  await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
});

afterAll(async () => {
  await mcp.close();
  screen.crash();
  await workspace.stop();
});

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await mcp.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return JSON.parse(content?.text ?? "null");
}

const agentFocus = () =>
  screen.client.presence.find(({ actorId }) => actorId === agent.actor.id)?.focus;

it("shows an agent's focus and edits live, like a person's", async () => {
  const id = await screen.client.create("task", { title: "Prepare offer" });
  await vi.waitFor(() => expect(screen.client.pendingCount).toBe(0));

  await call("get", { id });
  await vi.waitFor(() =>
    expect(agentFocus()).toEqual({ entityId: id, field: null, activity: "viewing" }),
  );

  await call("focus", { entityId: id, field: "notes", activity: "editing" });
  await vi.waitFor(() => expect(agentFocus()).toMatchObject({ field: "notes" }));

  await call("update_task", { id, title: "Prepare the offer" });
  await vi.waitFor(() => {
    expect(agentFocus()).toEqual({ entityId: id, field: "title", activity: "editing" });
    expect(screen.client.get(id)?.data).toMatchObject({ title: "Prepare the offer" });
    expect(screen.client.get(id)?.updatedBy).toBe(agent.actor.id);
  });

  await call("create_comment", { targetId: id, body: "Done, please check." });
  await vi.waitFor(() =>
    expect(screen.client.list("comment")).toMatchObject([{ data: { targetId: id } }]),
  );
  expect(await call("get", { id })).toMatchObject({ comments: [{ createdBy: agent.actor.id }] });
});

it("tells an agent what people are doing", async () => {
  const id = await screen.client.create("task", { title: "Look here" });
  await vi.waitFor(() => expect(screen.client.pendingCount).toBe(0));
  const focus = { entityId: id, field: "title", activity: "editing" } as const;
  screen.client.setFocus(focus);
  await vi.waitFor(async () => {
    const members = await call<{ name: string; sessions: object[] }[]>("who_is_here");
    expect(members.find(({ name }) => name === "Anna")?.sessions).toEqual([{ focus }]);
  });
});

it("lets an agent find, inspect and undo changes", async () => {
  const created = await call<Entity<"task">>("create_task", { title: "100% sure", status: "next" });
  expect(await call("find", { type: "task", text: "0% s", status: "next" })).toMatchObject([
    { id: created.id },
  ]);
  await call("update_task", { id: created.id, status: "done", dueOn: "2026-03-10" });
  const due = (dueUntil: string) => call("find", { type: "task", text: "100%", dueUntil });
  expect(await due("2026-03-10")).toHaveLength(1);
  expect(await due("2026-03-09")).toEqual([]);
  await call("delete", { type: "task", id: created.id });
  expect(await call("find", { type: "task", text: "100%" })).toEqual([]);
  const versions = await call<EntityVersion[]>("history", { id: created.id });
  expect(versions.map(({ operation }) => operation)).toEqual(["delete", "update", "create"]);
  expect(await call("restore", { type: "task", id: created.id, version: 1 })).toMatchObject({
    deleted: false,
    data: { status: "next" },
  });
});

it("lets an agent write in a document next to a person", async () => {
  interface Read extends Entity<"document"> {
    blocks: { id: string; revision: string; markdown: string }[];
  }
  const created = await call<Read>("create_document", {
    title: "Offer",
    markdown: "# Offer\n\nWe build your website.\n\n- Design\n- Code",
  });
  expect(created.blocks.map(({ markdown }) => markdown)).toEqual([
    "# Offer",
    "We build your website.",
    "* Design",
    "* Code",
  ]);
  const { id } = created;
  await vi.waitFor(() => expect(screen.client.get(id)).toBeDefined());
  const body = await screen.client.openBody("document", id);
  const [, sentence, design] = created.blocks;

  // A person types at the end of the sentence the agent is about to change.
  const find = (node: Y.XmlFragment): Y.XmlText | undefined => {
    for (const child of node.toArray()) {
      if (child instanceof Y.XmlText && child.toString().includes("website")) return child;
      const found = child instanceof Y.XmlElement ? find(child) : undefined;
      if (found) return found;
    }
    return undefined;
  };
  const text = await vi.waitFor(() => {
    const found = find(body.doc.getXmlFragment(BODY_FRAGMENT));
    if (!found) throw new Error("Text has not arrived");
    return found;
  });
  const editing = call<Read>("edit_text", {
    id,
    changes: [
      { action: "delete", blockId: design?.id, revision: design?.revision },
      {
        action: "replace",
        blockId: sentence?.id,
        revision: sentence?.revision,
        markdown: "We build your **new** website.",
      },
      { action: "append", markdown: "Valid until May." },
    ],
  });
  text.insert(text.length, " Promised.");
  await vi.waitFor(() => {
    expect(agentFocus()).toMatchObject({ entityId: id, field: "body", activity: "editing" });
    expect(agentFocus()?.cursor).toBeDefined();
  });
  await editing;
  await body.flush();
  await vi.waitFor(async () => {
    const { blocks } = await call<Read>("get", { id });
    expect(blocks.map(({ markdown }) => markdown)).toEqual([
      "# Offer",
      "We build your **new** website. Promised.",
      "* Code",
      "Valid until May.",
    ]);
  });
  const [latest] = await call<EntityVersion[]>("history", { id });
  expect(latest?.changes.map(({ actorId }) => actorId).sort()).toEqual(
    [agent.actor.id, anna.actor.id].sort(),
  );
  body.close();
  await expect(
    call("edit_text", {
      id,
      changes: [
        { action: "append", markdown: "Must not appear" },
        {
          action: "replace",
          blockId: sentence?.id,
          revision: sentence?.revision,
          markdown: "Based on what I read earlier",
        },
      ],
    }),
  ).rejects.toThrow("has changed since you read it");
  expect((await call<Read>("get", { id })).blocks).toHaveLength(4);
});

it("explains why a change was refused", async () => {
  await expect(call("update_task", { id: crypto.randomUUID(), title: "x" })).rejects.toThrow(
    "The record does not exist",
  );
});

it("works through the whole chain from a contact to the money", async () => {
  type Made = { id: string };
  const { id: companyId } = await call<Made>("create_company", { name: "Example Ltd" });
  const { id: proposalId } = await call<Made>("create_proposal", {
    title: "Offer",
    companyId,
    markdown: "What we **do**",
  });
  await call("create_line_item", { proposalId, title: "Work", unitPrice: 10_000 });
  expect(await call("get", { id: proposalId })).toMatchObject({
    blocks: [{ markdown: expect.stringContaining("**do**") }],
  });
  expect(await call("find", { type: "line_item", linkedTo: proposalId })).toHaveLength(1);
  expect(
    await call("find", { type: "proposal", linkedTo: companyId, status: "draft" }),
  ).toHaveLength(1);
  expect(await call("find", { type: "proposal", status: "nonsense" })).toEqual([]);

  const today = new Date().toISOString().slice(0, 10);
  await call("create_balance", { on: today, amount: 500 });
  await call("create_payment", { title: "Half", direction: "in", amount: 250, dueOn: today });
  expect(await call("forecast", { weeks: 1 })).toMatchObject([{ in: 250, balance: 750 }]);
  const { id: recurringId } = await call<Made>("create_recurring_payment", {
    title: "Rent",
    direction: "out",
    amount: 100,
    rhythm: "monthly",
    startsOn: today,
  });
  expect(await call("forecast", { weeks: 1 })).toMatchObject([{ out: 100, balance: 650 }]);
  await call("create_payment", {
    title: "Rent, with heating",
    direction: "out",
    amount: 130,
    dueOn: today,
    recurringId,
    recurringOn: today,
  });
  expect(await call("forecast", { weeks: 1 })).toMatchObject([{ out: 130, balance: 620 }]);

  await call("delete", { type: "proposal", id: proposalId });
  expect(await call("find", { type: "line_item", linkedTo: proposalId })).toEqual([]);
  await call("erase", { type: "proposal", id: proposalId });
  await expect(call("get", { id: proposalId })).rejects.toThrow("does not exist");
});

it("puts things in order, and starts with what the settings say", async () => {
  type Item = Entity<"line_item">;
  const [settings] = await call<Entity<"settings">[]>("find", { type: "settings" });
  await call("update_settings", { id: settings?.id, taxRate: 10 });
  const { id: proposalId } = await call<Item>("create_proposal", { title: "Offer" });
  const add = (title: string) => call<Item>("create_line_item", { proposalId, title });
  const items = [await add("one"), await add("two"), await add("three")];
  expect(items.map(({ data }) => data.taxRate)).toEqual([10, 10, 10]);
  const move = (index: number, afterId: string | null) =>
    call("move", { type: "line_item", id: items[index]?.id, afterId });
  await move(2, null);
  await move(0, items[1]?.id ?? "");
  const found = await call<Item[]>("find", { type: "line_item", linkedTo: proposalId });
  expect(found.toSorted(comparePositions).map(({ data }) => data.title)).toEqual([
    "three",
    "two",
    "one",
  ]);
  await expect(move(0, proposalId)).rejects.toThrow("same list");
  await expect(call("delete", { type: "settings", id: settings?.id })).rejects.toThrow(
    "cannot be deleted",
  );
});
