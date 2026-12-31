import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type Entity, type EntityVersion, entityDefinitions, entityTypes } from "@unite/contracts";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { publishForAll } from "./template-files.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let screen: Device;
let mcp: Client;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  screen = await Device.start(workspace.url, ben);
  mcp = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${anna.token}` } },
  });
  await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
});

afterAll(async () => {
  await mcp.close();
  screen.crash();
  await workspace.stop();
});

async function call<T = Entity>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await mcp.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return JSON.parse(content?.text ?? "null");
}

const createdAt = "2021-03-31T09:30:00.000Z";
const updatedAt = "2022-05-01T00:00:00.000Z";
const later = "2023-01-02T10:00:00.000Z";
const isRecent = (moment: string) => Date.now() - Date.parse(moment) < 60_000;

it("keeps the dates of every type, when creating and when changing", async () => {
  const company = await call("create_company", { name: "Old" });
  const meeting = await call("create_meeting", { title: "Old" });
  const proposal = await call("create_proposal", { title: "Old" });
  const project = await call("create_project", { name: "Old" });
  const conversation = await call("create_conversation", {});
  const opportunity = await call("create_opportunity", { name: "Old" });
  const contact = await call("create_contact", { name: "Old" });
  const { templateId } = await publishForAll(workspace, anna.actor);
  const money = { title: "Old", amount: 1 };
  const fields: Record<string, object> = {
    category: { title: "A", kind: "income" },
    company: { name: "A" },
    contact: { name: "A" },
    opportunity: { name: "A" },
    opportunity_contact: { opportunityId: opportunity.id, contactId: contact.id },
    goal: { title: "A" },
    transcript: { meetingId: meeting.id },
    idea: { title: "A" },
    feedback: { statement: "A" },
    automation: { title: "A", markdown: "Some text" },
    project: { name: "A" },
    task: { title: "A" },
    document: { title: "A", markdown: "Some text" },
    meeting: { title: "A", markdown: "Some text" },
    attendee: { meetingId: meeting.id, name: "A" },
    reference: { fromId: meeting.id, toId: project.id },
    proposal: { title: "A", markdown: "Some text" },
    line_item: { proposalId: proposal.id, title: "A" },
    income: { ...money, dueOn: "2021-01-01" },
    expense: { ...money, rhythm: "monthly", dueOn: "2021-01-01" },
    invoice: { title: "Invoice" },
    conversation: {},
    participant: { conversationId: conversation.id, actorId: ben.actor.id },
    message: { conversationId: conversation.id, body: "A" },
    file: { name: "a.txt", mimeType: "text/plain", text: "A" },
    comment: { targetId: company.id, body: "A" },
    asset: { templateId, title: "A" },
  };
  const missing = entityTypes.filter((type) => !(type in fields));
  expect(missing.toSorted()).toEqual([
    // Come with their code, see `assets.test.ts`.
    "design_system",
    "notification",
    "run",
    "settings",
    "template",
    "view",
  ]);

  for (const [type, data] of Object.entries(fields)) {
    const made = await call(`create_${type}`, { ...data, createdAt, updatedAt: "2022-05-01" });
    expect(made, type).toMatchObject({ createdAt, updatedAt });
    // Only the dates.
    const moved = await call(`update_${type}`, { id: made.id, updatedAt: later });
    expect(moved, type).toMatchObject({ createdAt, updatedAt: later, data: made.data });
    const both = await call(`update_${type}`, { id: made.id, createdAt: "2020-01-01" });
    expect(both, type).toMatchObject({
      createdAt: "2020-01-01T00:00:00.000Z",
      updatedAt: later,
    });
    // A conversation is only on the devices of those who take part in it.
    if (type === "conversation") continue;
    const seen = { createdAt: both.createdAt, updatedAt: later };
    await vi.waitFor(() => expect(screen.client.get(made.id), type).toMatchObject(seen));
  }
  const settings = await call<Entity[]>("find", { type: "settings" });
  const dated = { id: settings[0]?.id, createdAt, updatedAt };
  expect(await call("update_settings", dated)).toMatchObject({ createdAt, updatedAt });
});

it("changes fields and dates in one go, and forgets them with the next change", async () => {
  const { id } = await call("create_task", { title: "Old", createdAt });
  expect(await call("get", { id })).toMatchObject({ createdAt, updatedAt: createdAt });
  expect(await call("update_task", { id, title: "Newer", updatedAt })).toMatchObject({
    createdAt,
    updatedAt,
    data: { title: "Newer" },
  });
  const now = await call("update_task", { id, title: "New" });
  expect(now.createdAt).toBe(createdAt);
  expect(isRecent(now.updatedAt)).toBe(true);

  // The history is about what happened here.
  const history = await call<EntityVersion[]>("history", { id });
  expect(history.every(({ startedAt }) => isRecent(startedAt))).toBe(true);
  await call("update_task", { id, createdAt: "2020-01-01" });
  const [last] = await call<EntityVersion[]>("history", { id });
  expect(last?.changes[0]?.fields).toContain("createdAt");

  // The trash counts from the day of deleting.
  await call("update_task", { id, updatedAt });
  await call("delete", { type: "task", id });
  const deleted = await call("get", { id });
  expect(isRecent(deleted.updatedAt)).toBe(true);
  const { version } = deleted;
  expect(await call("restore", { type: "task", id, version })).toMatchObject({
    deleted: false,
    createdAt: "2020-01-01T00:00:00.000Z",
  });
});

it("refuses dates that cannot be", async () => {
  const create = (dates: object) => call("create_task", { title: "Odd", ...dates });
  await expect(create({ createdAt: "2999-01-01" })).rejects.toThrow("in the future");
  await expect(create({ createdAt: later, updatedAt })).rejects.toThrow("before createdAt");
  await expect(create({ createdAt: "yesterday" })).rejects.toThrow();
  await expect(create({ createdAt: "2021-03-31T09:30:00" })).rejects.toThrow();
  const { id } = await create({});
  await expect(call("update_task", { id, updatedAt })).rejects.toThrow("set both");
  // Already tomorrow somewhere.
  const soon = new Date(Date.now() + 3_600_000).toISOString();
  expect(isRecent((await create({ createdAt: soon })).createdAt)).toBe(true);
  expect(await create({ createdAt: "2021-03-31T11:30:00+02:00" })).toMatchObject({ createdAt });
  await expect(
    workspace.sql.query("update entity set updated_at = '1990-01-01' where id = $1", [id]),
  ).rejects.toThrow("entity_dated");
});

it("imports with dates, in order, without calling anyone", async () => {
  const inbox = () => screen.client.list("notification").length;
  const before = inbox();
  const dates = { createdAt, updatedAt };
  const results = await call<{ id: string; error?: string }[]>("create_many", {
    records: [
      { ref: "doc", type: "document", data: { title: "Moved in", ...dates }, markdown: "# Text" },
      { type: "comment", data: { targetId: "$doc", body: "@Ben look", ...dates } },
      {
        type: "task",
        data: { title: "Moved", assigneeId: ben.actor.id, status: "done", ...dates },
      },
      { type: "task", data: { title: "Bad", createdAt: "2999-01-01" } },
      { type: "task", data: { title: "Moved newest", createdAt, updatedAt: later } },
    ],
  });
  expect(results.map(({ error }) => Boolean(error))).toEqual([false, false, false, true, false]);
  for (const index of [0, 1, 2]) {
    expect(await call("get", { id: results[index]?.id })).toMatchObject(dates);
  }
  // It was finished back then, not today.
  expect(await call("get", { id: results[2]?.id })).toMatchObject({
    data: { closedAt: updatedAt },
  });
  const found = await call<Entity[]>("find", { type: "task", text: "Moved" });
  expect(found.map(({ id }) => id)).toEqual([results[4]?.id, results[2]?.id]);

  await vi.waitFor(() => expect(screen.client.get(results[4]?.id ?? "")).toBeDefined());
  expect(inbox()).toBe(before);
  await call("create_task", { title: "Today", assigneeId: ben.actor.id });
  await vi.waitFor(() => expect(inbox()).toBe(before + 1));
});

it("offers the dates in every tool that writes records", async () => {
  const { tools } = await mcp.listTools();
  const writing = tools.filter(({ name }) =>
    /^(create|update)_(?!many|member|download)/.test(name),
  );
  expect(writing.length).toBeGreaterThan(2 * (Object.keys(entityDefinitions).length - 6));
  for (const { name, inputSchema } of writing) {
    expect(Object.keys(inputSchema.properties ?? {}), name).toEqual(
      expect.arrayContaining(["createdAt", "updatedAt"]),
    );
  }
});
