import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Actor, Entity } from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ActorsService } from "../src/actors/actors.service.js";
import { UploadsService } from "../src/files/uploads.service.js";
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

    const second = await call<Results>("create_many", { importId, records });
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

describe("answers", () => {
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
    const deleted = await ask("delete", { type: "document", id });
    expect(deleted.length).toBeLessThan(2_000);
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
