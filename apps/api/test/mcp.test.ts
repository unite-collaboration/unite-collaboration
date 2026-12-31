import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { BODY_FRAGMENT, comparePositions, type Entity, type EntityVersion } from "@unite/contracts";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { dayOf } from "../src/sync/invoices.js";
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

/** An agent stays for a second wherever it is, so that people can see it. */
const moves = { timeout: 3_000 };
const agentFocus = () =>
  screen.client.presence.find(({ actorId }) => actorId === agent.actor.id)?.focus;

it("shows an agent's focus and edits live, like a person's", async () => {
  const id = await screen.client.create("task", { title: "Prepare offer" });
  await vi.waitFor(() => expect(screen.client.pendingCount).toBe(0));

  await call("get", { id });
  await vi.waitFor(
    () => expect(agentFocus()).toEqual({ entityId: id, field: null, activity: "viewing" }),
    moves,
  );

  await call("focus", { entityId: id, field: "body", activity: "editing" });
  await vi.waitFor(() => expect(agentFocus()).toMatchObject({ field: "body" }), moves);

  await call("update_task", { id, title: "Prepare the offer" });
  await vi.waitFor(() => {
    expect(agentFocus()).toEqual({ entityId: id, field: "title", activity: "editing" });
    expect(screen.client.get(id)?.data).toMatchObject({ title: "Prepare the offer" });
    expect(screen.client.get(id)?.updatedBy).toBe(agent.actor.id);
  }, moves);

  await call("create_comment", { targetId: id, body: "Done, please check." });
  await vi.waitFor(() =>
    expect(screen.client.list("comment")).toMatchObject([{ data: { targetId: id } }]),
  );
  expect(await call("get", { id })).toMatchObject({ comments: [{ createdBy: agent.actor.id }] });
});

it("says what the address of a record looks like", () => {
  expect(mcp.getInstructions()).toMatch(/the address https?:\/\/[^/#]+\/<list>\/<id>, without a #/);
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
  const created = await call<Entity<"task">>("create_task", {
    title: "100% sure",
    status: "next",
    assigneeId: agent.actor.id,
  });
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
  const { id } = await call<Entity>("create_document", {
    title: "Offer",
    markdown: "# Offer\n\nWe build your website.\n\n- Design\n- Code",
  });
  const created = await call<Read>("get", { id });
  expect(created.blocks.map(({ markdown }) => markdown)).toEqual([
    "# Offer",
    "We build your website.",
    "* Design",
    "* Code",
  ]);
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
  }, moves);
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

  const today = dayOf(new Date());
  const none = { done: 0, fixed: 0, possible: 0 };
  await call("create_income", { title: "Half", amount: 250, dueOn: today });
  expect(await call("finances", { months: 1 })).toMatchObject({
    in: { ...none, fixed: 250 },
    out: none,
    months: [{ from: `${today.slice(0, 7)}-01`, in: { fixed: 250 } }],
  });
  // What is late is named, because it counts and yet may never come.
  const late = { title: "Late", amount: 6, tax: 1, dueOn: "2020-01-01" };
  const { id: lateId } = await call<Made>("create_income", late);
  const entry = { id: lateId, type: "income", title: "Late", direction: "in", amount: 5 };
  expect(await call("finances", { months: 1 })).toMatchObject({
    in: { fixed: 255 },
    overdue: [{ ...entry, on: "2020-01-01" }],
  });
  await call("delete", { type: "income", id: lateId });
  const { id: recurringId } = await call<Made>("create_expense", {
    title: "Rent",
    amount: 100,
    rhythm: "monthly",
    dueOn: today,
  });
  expect(await call("finances", { months: 1 })).toMatchObject({ out: { fixed: 100 } });
  await call("create_expense", {
    title: "Rent, with heating",
    amount: 130,
    dueOn: today,
    recurringId,
    recurringOn: today,
  });
  expect(await call("finances", { months: 1 })).toMatchObject({ out: { fixed: 130 } });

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

it("keeps documents inside each other, and shows and changes their order", async () => {
  type Made = Entity<"document">;
  const add = (title: string, parentId?: string) =>
    call<Made>("create_document", { title, ...(parentId && { parentId }) });
  const handbook = await add("Handbook");
  const [travel, tools] = [await add("Travel", handbook.id), await add("Tools", handbook.id)];
  const trains = await add("Trains", travel.id);
  const outline = async (id?: string) => {
    const result = await mcp.callTool({ name: "outline", arguments: id ? { id } : {} });
    const [content] = result.content as { text: string }[];
    return content?.text.replace(/ \([^)]*\)/g, "").split("\n");
  };
  expect(await outline(handbook.id)).toEqual([
    "- Handbook",
    "  - Travel",
    "    - Trains",
    "  - Tools",
  ]);
  expect(await outline(travel.id)).toEqual(["- Travel", "  - Trains"]);
  // Next to one that is somewhere else, it moves there.
  await call("move", { type: "document", id: trains.id, afterId: tools.id });
  await call("move", { type: "document", id: tools.id, afterId: null });
  expect(await outline(handbook.id)).toEqual([
    "- Handbook",
    "  - Tools",
    "  - Travel",
    "  - Trains",
  ]);
  expect(await outline()).toEqual(expect.arrayContaining(["- Handbook", "  - Trains"]));
  await expect(call("update_document", { id: handbook.id, parentId: tools.id })).rejects.toThrow(
    "inside itself",
  );
  await expect(
    call("move", { type: "document", id: handbook.id, afterId: tools.id }),
  ).rejects.toThrow("inside itself");
});

it("breaks a task into subtasks", async () => {
  type Made = Entity<"task">;
  const main = await call<Made>("create_task", { title: "Fair" });
  const steps: Made[] = [];
  for (const title of ["Book", "Pack"]) {
    steps.push(await call<Made>("create_task", { title, parentId: main.id }));
  }
  const inside = await call<Made[]>("find", { linkedTo: main.id, type: "task" });
  expect(inside.map(({ id }) => id).sort()).toEqual(steps.map(({ id }) => id).sort());
  // They have a place among all tasks, so one can go next to any other.
  await call("move", { type: "task", id: steps[1]?.id, afterId: main.id });
  await expect(call("update_task", { id: main.id, parentId: steps[0]?.id })).rejects.toThrow(
    "a subtask of itself",
  );
});

it("takes in a lot at once", async () => {
  type Result = { ref?: string; id?: string; error?: string }[];
  const pages = Array.from({ length: 45 }, (_, index) => ({
    type: "document",
    data: { title: `Page ${index}`, parentId: "$root", companyId: "$acme" },
    markdown: `# Page ${index}\n\nSome **text**.\n\n- One\n- Two\n\n| A | B |\n| - | - |\n| 1 | 2 |`,
  }));
  const results = await call<Result>("create_many", {
    records: [
      { ref: "acme", type: "company", data: { name: "Acme, imported" } },
      { ref: "root", type: "document", data: { title: "Imported" } },
      ...pages,
      { ref: "bad", type: "task", data: { title: "" } },
      { type: "comment", data: { targetId: "$bad", body: "Lost" } },
      { type: "task", data: { title: "$acme is not a link here", aboutId: "$acme" } },
    ],
  });
  expect(results).toHaveLength(50);
  const failed = results.filter(({ error }) => error);
  expect(failed).toMatchObject([
    { ref: "bad", error: expect.stringContaining("Must not be empty") },
    { error: "A linked record does not exist" },
  ]);
  const [company, root, page] = results;
  expect(await call("find", { type: "task", linkedTo: company?.id })).toMatchObject([
    { data: { title: "$acme is not a link here" } },
  ]);
  expect(await call("get", { id: page?.id })).toMatchObject({
    data: { parentId: root?.id, companyId: company?.id },
    blocks: [
      { markdown: "# Page 0" },
      { markdown: "Some **text**." },
      { markdown: "* One" },
      { markdown: "* Two" },
      { markdown: expect.stringContaining("| 1") },
    ],
  });
  const more = pages.map(({ type }, index) => ({
    type,
    data: { title: `More ${index}`, companyId: company?.id },
  }));
  await call("create_many", { records: more });
  await call("create_many", { records: more.slice(0, 15) });
  const query = { type: "document", linkedTo: company?.id };
  const [first, rest] = [
    await call<Entity[]>("find", query),
    await call<Entity[]>("find", { ...query, offset: 100 }),
  ];
  expect([first.length, rest.length]).toEqual([100, 5]);
  expect(new Set([...first, ...rest].map(({ id }) => id)).size).toBe(105);

  const twice = { ref: "x", type: "company", data: { name: "Twice" } };
  await expect(call("create_many", { records: [twice, twice] })).rejects.toThrow("same ref");
}, 60_000);

it("writes a long text at once", async () => {
  const markdown = Array.from({ length: 1_500 }, (_, index) => `Paragraph ${index}, **bold**.`);
  const started = performance.now();
  const { id } = await call<Entity>("create_document", {
    title: "Long",
    markdown: markdown.join("\n\n"),
  });
  expect(performance.now() - started).toBeLessThan(15_000);
  let [count, offset] = [0, 0 as number | undefined];
  while (offset !== undefined) {
    type Page = { blocks: object[]; nextOffset?: number };
    const page: Page = await call("get", { id, offset });
    count += page.blocks.length;
    offset = page.nextOffset;
  }
  expect(count).toBe(1_500);
}, 30_000);

it("knows what is paid of a proposal, and what money was for", async () => {
  const { id: proposalId } = await call<Entity>("create_proposal", { title: "In parts" });
  await call("create_line_item", { proposalId, title: "Work", unitPrice: 10_000, taxRate: 20 });
  const pay = (amount: number, paidOn: string | null) =>
    call("create_income", {
      title: "Part",
      amount,
      dueOn: "2026-01-01",
      paidOn,
      proposalId,
    });
  await pay(4_000, "2026-01-02");
  await pay(5_000, null);
  expect(await call("get", { id: proposalId })).toMatchObject({
    money: { gross: 12_000, paid: 4_000, planned: 5_000, unplanned: 3_000 },
  });
  // What is charged every month is no part of that, and what may be used at most changes no sum.
  await call("create_line_item", {
    proposalId,
    title: "Licence",
    unitPrice: 90_000,
    taxRate: 20,
    rhythm: "monthly",
    maxQuantity: 5,
  });
  expect(await call("get", { id: proposalId })).toMatchObject({
    money: {
      gross: 12_000,
      unplanned: 3_000,
      recurring: [{ rhythm: "monthly", net: 90_000, tax: 18_000, gross: 108_000 }],
    },
  });
  const { id: categoryId } = await call<Entity>("create_category", {
    title: "Prizes",
    kind: "income",
  });
  const { id } = await call<Entity>("create_income", {
    title: "Grant",
    categoryId,
    amount: 1,
    dueOn: "2026-01-01",
  });
  expect(await call("find", { type: "income", linkedTo: categoryId })).toMatchObject([{ id }]);
  await expect(
    call("create_expense", { title: "Rent", amount: 1, dueOn: "2026-01-01", categoryId }),
  ).rejects.toThrow("a category of the kind expense");
  // What is overdue counts today.
  const from = new Date().toISOString().slice(0, 7);
  const about = { from, months: 2, categoryIds: [categoryId] };
  expect(await call("finances", about)).toMatchObject({
    categories: [{ category: "Prizes", categoryId, direction: "in", amount: 1 }],
  });
});

it("takes a file that was uploaded before", async () => {
  const content = "x".repeat(300_000);
  const hash = createHash("sha256").update(content).digest("hex");
  const file = { name: "large.txt", mimeType: "text/plain", hash };
  await expect(call("create_file", file)).rejects.toThrow("no uploaded content");
  const response = await fetch(`${workspace.url}/api/blobs/${hash}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${agent.token}`,
      "content-type": "application/octet-stream",
    },
    body: content,
  });
  expect(response.status).toBe(204);
  expect(await call("create_file", file)).toMatchObject({ data: { hash, size: 300_000 } });
  await expect(call("create_file", { ...file, text: "x" })).rejects.toThrow("exactly one");
});

it("gives out originals without a token, for as long as whoever asked may see them", async () => {
  const { id } = await call<Entity>("create_file", {
    name: "Beleg März.txt",
    mimeType: "text/plain",
    text: "27,40",
  });
  const draft = await call<Entity>("create_invoice", { title: "Poster" });
  const task = await call<Entity>("create_task", { title: "Not a file" });
  const plan = await call<{
    files: { id: string; url: string; name?: string; mimeType: string }[];
    missing: string[];
  }>("create_download", { ids: [id, draft.id, task.id, id] });
  expect(plan.missing).toEqual([task.id]);
  expect(plan.files).toMatchObject([
    { id, name: "Beleg März.txt", mimeType: "text/plain", size: 5 },
    { id: draft.id, mimeType: "application/pdf" },
  ]);
  const [bill = "", pdf = ""] = plan.files.map(({ url }) => workspace.url + new URL(url).pathname);
  // A connection may break, so it works again.
  for (let time = 0; time < 2; time++) {
    const answer = await fetch(bill);
    expect(await answer.text()).toBe("27,40");
    expect(answer.headers.get("content-disposition")).toContain("Beleg%20M%C3%A4rz.txt");
  }
  const printed = Buffer.from(await (await fetch(pdf)).arrayBuffer());
  expect(printed.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await fetch(`${workspace.url}/api/downloads/guessed`)).status).toBe(404);

  const disable = (at: string) =>
    workspace.sql.query(`update actor set disabled_at = ${at} where id = $1`, [agent.actor.id]);
  await disable("now()");
  expect((await fetch(bill)).status).toBe(404);
  await disable("null");
  expect((await fetch(bill)).status).toBe(200);
  await call("delete", { type: "file", id });
  await call("erase", { type: "file", id });
  expect((await fetch(bill)).status).toBe(404);
});

it("stays there for everybody while it reads a text that was made to keep it busy", async () => {
  // 32 lists inside of each other, on every line. Reading all of it takes minutes.
  const markdown = Array(3_000)
    .fill(`${"+ ".repeat(32)}a`)
    .join("\n");
  const { id } = await call<Entity>("create_document", { title: "Lists" });
  const writing = call("edit_text", { id, changes: [{ action: "append", markdown }] }).catch(
    (error: Error) => error.message,
  );
  for (let round = 0; round < 10; round++) {
    const start = Date.now();
    expect((await fetch(`${workspace.url}/api/health`)).ok).toBe(true);
    expect(Date.now() - start).toBeLessThan(1_000);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect(await writing).toContain("could not be read");
  // The next one is read again, also a long one.
  const text = "A long text. ".repeat(1_000).trim();
  await call("edit_text", { id, changes: [{ action: "append", markdown: text }] });
  const { blocks } = await call<{ blocks: { markdown: string }[] }>("get", { id });
  expect(blocks.at(-1)?.markdown).toBe(text);
}, 60_000);
