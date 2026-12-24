import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Actor, Entity } from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { ActorsService } from "../src/actors/actors.service.js";
import { readUtterances, replaceUtterances } from "../src/documents/transcript.js";
import { UploadsService } from "../src/files/uploads.service.js";
import { withMentions } from "../src/mcp/record-writer.service.js";
import { SyncService } from "../src/sync/sync.service.js";
import { Browser, join, newUser, query, workspace } from "./accounts.js";
import { eventually, type Member } from "./workspace.js";

let anna: Member;
let mcp: Client;

beforeAll(async () => {
  anna = await workspace.addMember("human", "Anna");
  mcp = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${anna.token}` } },
  });
  await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
});

afterAll(() => mcp.close());

async function ask(name: string, args: Record<string, unknown> = {}): Promise<string> {
  const result = await mcp.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return content?.text ?? "null";
}
const call = async <T = Entity>(name: string, args: Record<string, unknown> = {}): Promise<T> =>
  JSON.parse(await ask(name, args));

type Results = { ref?: string; id: string; done?: string; error?: string }[];
const countOf = async () => (await query("select count(*)::int as n from entity")).rows[0].n;

describe("members who are not here yet", () => {
  it("have their work waiting for them, and get no second account", async () => {
    const user = newUser({ name: "Vera Newly" });
    const invited = await call<Actor>("create_member", {
      email: user.email.toUpperCase(),
      name: "Vera",
    });
    expect(invited).toMatchObject({ kind: "human", name: "Vera", invited: true, disabled: false });
    expect(invited).not.toHaveProperty("note");
    // Once more is the same person.
    expect((await call<Actor>("create_member", { email: user.email, name: "V" })).id).toBe(
      invited.id,
    );
    const [task, , meeting] = await call<Results>("create_many", {
      importId: "vera-1",
      records: [
        {
          ref: "task",
          type: "task",
          data: { title: "Hers", status: "next", assigneeId: invited.id, createdById: invited.id },
        },
        { type: "comment", data: { targetId: "$task", body: "Mine", createdById: invited.id } },
        { ref: "meeting", type: "meeting", data: { title: "Long ago", on: "2024-05-01" } },
        { type: "attendee", data: { meetingId: "$meeting", actorId: invited.id } },
      ],
    });
    expect(meeting?.error).toBeUndefined();
    const { rows: alerts } = await query("select email_at from alert where email_at is not null");
    expect(alerts).toEqual([]);

    const browser = new Browser();
    expect(await browser.signIn(user)).toBe("signed-in");
    const me = (await browser.call("GET", "session")).body;
    expect(me.id).toBe(invited.id);
    const { actors, entities } = (await browser.call("GET", "sync/pull?cursor=0")).body;
    const same = actors.filter(({ name }: Actor) => name.startsWith("Vera"));
    expect(same).toMatchObject([{ id: invited.id, name: "Vera Newly", invited: false }]);
    const own = (id?: string) => entities.find((entity: Entity) => entity.id === id);
    expect(own(task?.id)).toMatchObject({ createdBy: me.id, data: { assigneeId: me.id } });
    const comment = entities.find(({ type }: Entity) => type === "comment");
    expect(comment).toMatchObject({ createdBy: me.id, data: { body: "Mine" } });
  });

  it("can only sign in if they may join, whoever added them", async () => {
    const stranger = { ...newUser(), email: "somebody@elsewhere.example", hd: "elsewhere.example" };
    const { note } = await call<{ note: string }>("create_member", {
      email: stranger.email,
      name: "Stranger",
    });
    expect(note).toContain("MEMBERS");
    const browser = new Browser();
    expect(await browser.signIn(stranger)).not.toBe("signed-in");
    expect(await browser.check()).toBe(401);
  });

  it("do not stand in the way of somebody whose address becomes theirs", async () => {
    const { user, id } = await join();
    const email = `other.${user.email}`;
    await call("create_member", { email, name: "Somebody else" });
    const browser = new Browser();
    expect(await browser.signIn({ ...user, email })).toBe("signed-in");
    expect((await browser.call("GET", "session")).body.id).toBe(id);
  });
});

describe("an import", () => {
  const importId = "notion-1";
  const from = (name: string) => ({ externalId: name, sourceUrl: `https://example.org/${name}` });
  const records = [
    { type: "company", data: { name: "Example Ltd", ...from("company-1") } },
    {
      type: "project",
      data: { name: "Website", companyId: "$company-1", createdAt: "2024-01-01", ...from("p-1") },
      markdown: "For [them](unite:company/$company-1).",
    },
    {
      type: "task",
      data: { title: "Old", status: "done", createdAt: "2024-01-02", ...from("t-1") },
    },
    { type: "comment", data: { targetId: "$t-1", body: "Said back then", ...from("c-1") } },
    {
      type: "meeting",
      data: { title: "Then", on: "2024-02-03", type: "retro", ...from("m-1") },
      markdown: "Notes",
      preparation: "- [x] Agenda",
      result: "It is good [16:45]",
    },
  ];

  it("makes nothing twice, and takes over what is new", async () => {
    const first = await call<Results>("create_many", { importId, records });
    expect(first.map(({ error }) => error)).toEqual(records.map(() => undefined));
    expect(first.map(({ done }) => done)).toEqual(records.map(() => "created"));
    const before = await countOf();
    const [company, project, task] = first;
    const { version } = await call("get", { id: project?.id });

    const skipped = await call<Results>("create_many", { importId, records });
    expect(skipped.map(({ id, done }) => [id, done])).toEqual(
      first.map(({ id }) => [id, "skipped"]),
    );
    const onConflict = "update";
    const second = await call<Results>("create_many", { importId, records, onConflict });
    expect(second.map(({ id }) => id)).toEqual(first.map(({ id }) => id));
    expect(second.map(({ done, error }) => error ?? done)).toEqual(records.map(() => "updated"));
    expect(await countOf()).toBe(before);
    // What is the same is not even written.
    const same = await call<Entity<"project"> & { blocks: { markdown: string }[] }>("get", {
      id: project?.id,
    });
    expect(same.version).toBe(version);
    expect(same).toMatchObject({
      externalId: "p-1",
      importId,
      sourceUrl: "https://example.org/p-1",
      data: { companyId: company?.id },
    });
    expect(same.blocks[0]?.markdown).toBe(`For [Example Ltd](unite:company/${company?.id}).`);

    const changed = [{ type: "company", data: { name: "Example GmbH", ...from("company-1") } }];
    await call("create_many", { records: changed });
    expect(await call("get", { id: company?.id })).toMatchObject({ data: { name: "Example Ltd" } });
    const refused = call("create_many", {
      records: [{ type: "task", data: { title: "Not written" } }, ...changed],
      onConflict: "error",
    });
    await expect(refused).rejects.toThrow("company-1");
    expect(await countOf()).toBe(before);
    await call("create_many", { records: changed, onConflict });
    expect(await call("get", { id: company?.id })).toMatchObject({
      data: { name: "Example GmbH" },
    });

    expect(await call("find", { type: "task", externalId: "t-1" })).toMatchObject([
      { id: task?.id, data: { status: "done", assigneeId: null } },
    ]);
    expect(await call("find", { type: "meeting", importId })).toHaveLength(1);
    const meeting = await call<{ blocks: { part: string; markdown: string }[] }>("get", {
      id: first[4]?.id,
    });
    expect(meeting.blocks.map(({ part }) => part)).toEqual(["preparation", "notes", "result"]);
  });

  it("can be connected in a second pass, by what things were called before", async () => {
    const results = await call<Results>("update_many", {
      records: [
        { externalId: "m-1", data: { projectId: "$p-1" }, result: "See [it](unite:task/$t-1)" },
        { externalId: "nothing", data: {} },
        { externalId: "c-1", data: { targetId: "$p-1" } },
      ],
    });
    expect(results.map(({ error }) => error)).toEqual([
      undefined,
      "The record does not exist",
      "targetId cannot change any more",
    ]);
    const [meeting] = await call<Entity<"meeting">[]>("find", {
      type: "meeting",
      externalId: "m-1",
    });
    const [project] = await call<Entity[]>("find", { type: "project", externalId: "p-1" });
    expect(meeting?.data.projectId).toBe(project?.id);
    const [task] = await call<Entity[]>("find", { type: "task", externalId: "t-1" });
    expect(await call("find", { type: "reference", linkedTo: task?.id })).toMatchObject([
      { data: { fromId: meeting?.id, kind: "mentioned" } },
    ]);
  });

  it("refuses the same name twice, wherever it is said", async () => {
    const other = await call("create_company", { name: "Other" });
    await expect(call("create_company", { name: "x", externalId: "company-1" })).rejects.toThrow(
      "already",
    );
    await expect(call("update_company", { id: other.id, externalId: "company-1" })).rejects.toThrow(
      "already",
    );
    expect(
      await call("create_many", {
        records: [{ type: "task", data: { title: "x", externalId: "company-1" } }],
      }),
    ).toMatchObject([{ error: expect.stringContaining("company") }]);
    const task = { title: "x", importId: "x", createdById: randomUUID() };
    await expect(call("create_task", task)).rejects.toThrow("no member");
  });

  it("is the only way to say that somebody else made something", async () => {
    const ben = await workspace.addMember("human", "Ben");
    const claim = { title: "Said by Ben", createdById: ben.actor.id };
    await expect(call("create_task", claim)).rejects.toThrow("importId");
    const imported = await call("create_task", { ...claim, importId: "claims" });
    expect(imported).toMatchObject({ createdBy: ben.actor.id, importId: "claims" });
    const own = await call("create_task", { title: "Mine", createdById: anna.actor.id });
    expect(own.createdBy).toBe(anna.actor.id);

    // Also not the agent of that person.
    const claude = await workspace.app.get(ActorsService).createAgent("Claude", anna.actor.id);
    const change = {
      id: randomUUID(),
      op: "create",
      type: "task",
      entityId: randomUUID(),
      data: { title: "Said by Anna" },
      origin: { createdById: anna.actor.id },
    };
    const [result] = await workspace.app.get(SyncService).push(claude.actor.id, [change]);
    expect(result).toMatchObject({
      status: "rejected",
      reason: expect.stringContaining("importId"),
    });
  });

  it("can be taken back as a whole, without anything else, and come again", async () => {
    const [project] = await call<Entity[]>("find", { type: "project", externalId: "p-1" });
    const own = await call("create_task", { title: "Made here", projectId: project?.id });
    const kept = await call("create_company", { name: "Not imported" });
    const { removed } = await call<{ removed: number }>("remove_import", { importId });
    expect(removed).toBeGreaterThan(0);
    for (const { data, type } of records) {
      expect(await call("find", { type, externalId: data.externalId }), type).toEqual([]);
    }
    for (const { id } of [own, kept]) {
      expect(await call("get", { id })).toMatchObject({ deleted: false });
    }
    expect(await call("remove_import", { importId })).toEqual({ removed: 0 });

    const again = await call<Results>("create_many", { importId, records });
    expect(again.map(({ error }) => error)).toEqual(records.map(() => undefined));
    expect(again[1]?.id).toBe(project?.id);
    expect(await call("get", { id: project?.id })).toMatchObject({ deleted: false });
  });
});

describe("uploads", () => {
  it("need no token, and make a large file a record", async () => {
    const opportunity = await call("create_opportunity", { name: "Large" });
    const { url, domain } = await call<{ url: string; domain: string }>("create_upload", {
      name: "Offer.pdf",
      mimeType: "application/pdf",
      targetId: opportunity.id,
      externalId: "file-1",
    });
    expect(domain).toBe("unite.example.org");
    const { pathname } = new URL(url);
    const send = (body: BodyInit, type = "application/octet-stream") =>
      fetch(`${workspace.url}${pathname}`, {
        method: "PUT",
        headers: { "content-type": type },
        body,
      });
    expect((await send("{}", "application/json")).status).toBe(400);
    const answer = await send(Buffer.alloc(5 * 1024 * 1024, "x"));
    expect(answer.status).toBe(200);
    const { id } = (await answer.json()) as { id: string };
    expect(await call("get", { id })).toMatchObject({
      createdBy: anna.actor.id,
      externalId: "file-1",
      data: { name: "Offer.pdf", size: 5 * 1024 * 1024, targetId: opportunity.id },
    });
    const { files } = await call<{ files: Entity[] }>("get", { id: opportunity.id });
    expect(files.map((file) => file.id)).toEqual([id]);
    // Once is enough, and guessing leads nowhere.
    expect((await send("again")).status).toBe(404);
    expect((await fetch(`${workspace.url}/api/uploads/x`, { method: "PUT" })).status).toBe(400);
  });

  it("stop working when their time is over, or whoever asked is gone", async () => {
    const uploads = workspace.app.get(UploadsService);
    const file = { data: { name: "x", mimeType: "text/plain" }, dates: {}, origin: {} };
    const send = (url: string) =>
      fetch(`${workspace.url}${new URL(url).pathname}`, {
        method: "PUT",
        headers: { "content-type": "application/octet-stream" },
        body: "x",
      });
    const gone = await workspace.addMember("human", "Gone");
    const { url } = uploads.plan(gone.actor.id, file);
    await query("update actor set disabled_at = now() where id = $1", [gone.actor.id]);
    expect((await send(url)).status).toBe(404);
    const late = uploads.plan(anna.actor.id, file);
    const { planned } = uploads as unknown as { planned: Map<string, { end: number }> };
    for (const plan of planned.values()) plan.end = Date.now() - 1;
    expect((await send(late.url)).status).toBe(404);
  });
});

describe("an import as a file", () => {
  type Result = {
    state: string;
    created: number;
    updated: number;
    errors: { line: number; externalId?: string; error: string }[];
  };
  const importId = "file-1";
  async function send(lines: (object | string)[], id: string | undefined = importId) {
    const plan = { purpose: "import", ...(id && { importId: id }) };
    const { url } = await call<{ url: string }>("create_upload", plan);
    const address = `${workspace.url}${new URL(url).pathname}`;
    const body = lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line)));
    const answer = await fetch(address, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: body.join("\n"),
    });
    expect(answer.status).toBe(200);
    const result = (await answer.json()) as Result;
    // Whoever did not wait for the answer can ask for it.
    expect(await (await fetch(address)).json()).toEqual(result);
    return result;
  }
  const one = async <T extends Entity["type"]>(type: T, externalId: string) => {
    const [found] = await call<Entity<T>[]>("find", { type, externalId });
    if (!found) throw new Error(`${externalId} is not there`);
    return found;
  };
  const say = (count: number, change: Record<number, string> = {}) =>
    Array.from({ length: count }, (_, index) => ({
      at: index * 5,
      speaker: index % 2 ? "Mia" : "Anna",
      attendeeId: index % 2 ? "$f-mia" : null,
      text: change[index] ?? `Sentence ${index}`,
    }));
  const records = (utterances = say(700)) => [
    // Each points to something further down.
    {
      type: "transcript",
      data: { meetingId: "$f-meeting", externalId: "f-transcript" },
      utterances,
    },
    { type: "attendee", data: { meetingId: "$f-meeting", name: "Mia", externalId: "f-mia" } },
    {
      type: "task",
      data: { title: "Call", projectId: "$f-project", externalId: "f-task" },
      markdown: "See [it](unite:meeting/$f-meeting).",
    },
    { type: "project", data: { name: "Website", externalId: "f-project" } },
    "",
    { type: "meeting", data: { title: "Weekly", externalId: "f-meeting" }, result: "1. A\n2. B" },
    // These two point to each other.
    { type: "document", data: { title: "A", aboutId: "$f-b", externalId: "f-a" } },
    { type: "task", data: { title: "B", aboutId: "$f-a", externalId: "f-b" } },
  ];

  it("takes any number of lines, also long transcripts and what points further down", async () => {
    expect(await send(records())).toMatchObject({
      state: "done",
      importId,
      created: 7,
      updated: 0,
      errors: [],
    });
    const [meeting, project, task] = [
      await one("meeting", "f-meeting"),
      await one("project", "f-project"),
      await one("task", "f-task"),
    ];
    expect(task).toMatchObject({ importId, data: { projectId: project.id } });
    expect(await call("find", { type: "reference", linkedTo: task.id })).toMatchObject([
      { data: { fromId: task.id, toId: meeting.id, kind: "mentioned" } },
    ]);
    const [a, b] = [await one("document", "f-a"), await one("task", "f-b")];
    expect([a.data.aboutId, b.data.aboutId]).toEqual([b.id, a.id]);
    const read = () =>
      call<{ total: number; utterances: { id: string; text: string; attendeeId: string }[] }>(
        "read_transcript",
        { meetingId: meeting.id, to: 30 },
      );
    const before = await read();
    expect(before.total).toBe(700);
    expect(before.utterances[1]?.attendeeId).toBe((await one("attendee", "f-mia")).id);

    // Once more changes nothing, and what is new only changes that.
    const { version } = await one("transcript", "f-transcript");
    expect(await send(records())).toMatchObject({ created: 0, updated: 7, errors: [] });
    expect(await read()).toEqual(before);
    expect((await one("transcript", "f-transcript")).version).toBe(version);
    await send(records(say(701, { 2: "Something else" })));
    const after = await read();
    expect(after.total).toBe(701);
    expect(after.utterances[2]?.text).toBe("Something else");
    const idsOf = ({ utterances }: typeof after) =>
      utterances.map(({ id }) => id).filter((_, index) => index !== 2);
    expect(idsOf(after)).toEqual(idsOf(before));
    // Nobody hears about any of it, and all of it can be taken back.
    expect(await call("inbox")).toEqual([]);
    expect((await call<{ removed: number }>("remove_import", { importId })).removed).toBe(7);
    expect(await send(records())).toMatchObject({ created: 0, updated: 7, errors: [] });
  });

  it("says which lines it refused, and takes the others", async () => {
    const { errors, created } = await send(
      [
        { type: "company", data: { name: "Good", externalId: "g-1" } },
        "{ not json",
        { type: "company", data: { name: "Again", externalId: "g-1" } },
        { type: "task", data: { title: "x", projectId: "$nowhere", externalId: "g-2" } },
        { type: "company", data: { name: "", externalId: "g-3" } },
        { type: "contact", data: { name: "Of it", companyId: "$g-3", externalId: "g-4" } },
        { type: "transcript", data: { meetingId: "$f-meeting" }, utterances: say(1) },
        { type: "company", data: { name: "x" }, utterances: say(1) },
      ],
      "refused",
    );
    expect(created).toBe(1);
    expect(errors.map(({ line }) => line)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(errors[1]?.error).toContain("g-1");
    expect(errors[2]).toMatchObject({
      externalId: "g-2",
      error: expect.stringContaining("nowhere"),
    });
    expect(errors[5]?.error).toContain("already has a transcript");
  });

  it("ends when whoever started it loses access", async () => {
    const leaving = await workspace.addMember("human", "Leaving");
    const names = Array.from({ length: 50 }, (_, index) => `left-${index}`);
    const lines = names.map((externalId) =>
      JSON.stringify({ type: "company", data: { name: externalId, externalId } }),
    );
    let steps = 0;
    const actors = workspace.app.get(ActorsService);
    const find = actors.find.bind(actors);
    const spy = vi.spyOn(actors, "find").mockImplementation(async (id) => {
      if (id === leaving.actor.id && ++steps === 5) {
        await query("update actor set disabled_at = now() where id = $1", [id]);
      }
      return find(id);
    });
    const { url } = workspace.app.get(UploadsService).planImport(leaving.actor.id, "left");
    const answer = await fetch(`${workspace.url}${new URL(url).pathname}`, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: lines.join("\n"),
    });
    spy.mockRestore();
    expect(await answer.json()).toMatchObject({ state: "failed" });
    const there = await call<Entity[]>("find", { type: "company", importId: "left" });
    expect(there.length).toBeGreaterThan(0);
    expect(there.length).toBeLessThan(5);
  });

  it("does not take long for names without an end, or the same sentence again and again", () => {
    const start = performance.now();
    const text = "(unite:task/$".repeat(15_000);
    expect(withMentions({ markdown: text }, new Map())).toEqual({ markdown: text });
    const doc = new Y.Doc();
    const said = (count: number) =>
      Array.from({ length: count }, () => ({ at: 0, speaker: "", attendeeId: null, text: "Yes" }));
    replaceUtterances(doc, said(20_000));
    const [first] = readUtterances(doc);
    expect(replaceUtterances(doc, said(20_000))).toBeUndefined();
    replaceUtterances(doc, [{ at: 0, speaker: "", attendeeId: null, text: "No" }, ...said(19_999)]);
    const after = readUtterances(doc);
    expect([after.length, after[0]?.text, after[1]?.id]).toEqual([20_000, "No", first?.id]);
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it("has a name even if nobody gave it one, so that it tells nobody", async () => {
    const { url: _, ...plan } = await call<{ url: string; importId: string }>("create_upload", {
      purpose: "import",
    });
    expect(plan.importId).toMatch(/^import-/);
    await expect(
      call("create_upload", { purpose: "import", createdAt: "2024-01-01" }),
    ).rejects.toThrow("createdAt");
    await expect(call("create_upload", { name: "x" })).rejects.toThrow("mimeType");
  });
});

describe("answers", () => {
  it("number the items of a list, and take them back the same way", async () => {
    type Read = { blocks: { id: string; revision: string; markdown: string }[] };
    const { id } = await call("create_document", {
      title: "List",
      markdown: "1. One\n2. Two\n3. Three\n\nText\n\n4. Four\n5. Five",
    });
    const read = async () => (await call<Read>("get", { id })).blocks;
    const blocks = await read();
    const said = ["1. One", "2. Two", "3. Three", "Text", "4. Four", "5. Five"];
    expect(blocks.map(({ markdown }) => markdown)).toEqual(said);
    const { id: blockId, revision } = blocks[1] ?? {};
    await call("edit_text", {
      id,
      changes: [
        { action: "replace", blockId, revision, markdown: "2. Second" },
        { action: "append", markdown: "9. Last" },
      ],
    });
    expect((await read()).map(({ markdown }) => markdown)).toEqual([
      "1. One",
      "2. Second",
      ...said.slice(2),
      "6. Last",
    ]);
  });

  it("to a change in a long text are short", async () => {
    const paragraphs = Array.from(
      { length: 400 },
      (_, index) => `${index % 40 ? "" : `# Chapter ${index / 40}\n\n`}${"Words ".repeat(40)}`,
    );
    const made = await ask("create_document", {
      title: "Long",
      markdown: paragraphs.join("\n\n"),
    });
    expect(made.length).toBeLessThan(2_000);
    const { id } = JSON.parse(made);
    type Read = {
      blocks: { id: string; revision: string; markdown: string }[];
      outline: { id: string; title: string; blocks: number }[];
      nextOffset?: number;
    };
    const { outline } = await call<Read>("get", { id, outline: true });
    expect(outline).toHaveLength(10);
    expect(outline[3]).toMatchObject({ title: "Chapter 3", level: 1, blocks: 41 });
    const section = await call<Read>("get", { id, section: outline[3]?.id });
    expect(section.blocks).toHaveLength(41);
    expect(section.nextOffset).toBeUndefined();
    const page = await call<Read>("get", { id });
    expect(page.nextOffset).toBe(page.blocks.length);
    const next = await call<Read>("get", { id, offset: page.nextOffset });
    expect(next.blocks[0]?.id).not.toBe(page.blocks.at(-1)?.id);

    const { id: blockId, revision } = section.blocks[1] ?? {};
    const edited = await ask("edit_text", {
      id,
      updatedAt: "2025-01-01",
      changes: [{ action: "replace", blockId, revision, markdown: "Shorter" }],
    }).catch((error: Error) => error.message);
    // Dates before it was created make no sense, here as everywhere.
    expect(edited).toContain("createdAt");
    const answer = await ask("edit_text", {
      id,
      changes: [
        { action: "replace", blockId, revision, markdown: "Shorter" },
        ...Array.from({ length: 30 }, (_, index) => ({ action: "append", markdown: `${index}` })),
      ],
    });
    expect(answer.length).toBeLessThan(2_000);
    expect(JSON.parse(answer)).toMatchObject({ id, more: 11 });
    expect(await call("delete", { type: "document", id })).toEqual({ deleted: id });
  });

  it("take a date for a change in a text that was really made earlier", async () => {
    const { id } = await call("create_document", { title: "Old", createdAt: "2024-01-01" });
    const changes = [{ action: "append", markdown: "Then" }];
    await call("edit_text", { id, changes, updatedAt: "2024-06-01" });
    await eventually(async () =>
      expect(await call("get", { id })).toMatchObject({ updatedAt: "2024-06-01T00:00:00.000Z" }),
    );
  });
});
