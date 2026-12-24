import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  type Entity,
  type EntityVersion,
  findTimes,
  type SearchResult,
  UTTERANCES,
  type Utterance,
} from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let a: Device;
let b: Device;
let mcp: Client;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, ben);
  mcp = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${anna.token}` } },
  });
  await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
});

afterAll(async () => {
  await mcp.close();
  a.crash();
  b.crash();
  await workspace.stop();
});

const settle = () => haveSettled(workspace, [a, b]);
async function call<T = Entity>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await mcp.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return JSON.parse(content?.text ?? "null");
}

interface Block {
  id: string;
  revision: string;
  part?: string;
  markdown: string;
}
const blocksOf = async (id: string) => (await call<{ blocks: Block[] }>("get", { id })).blocks;
const textOf = async (id: string) =>
  (await blocksOf(id)).map(({ markdown }) => markdown).join("\n\n");
const append = (id: string, markdown: string, more: object = {}) =>
  call("edit_text", { id, changes: [{ action: "append", markdown, ...more }] });
const linksOf = (id: string) =>
  call<Entity<"reference">[]>("find", { type: "reference", linkedTo: id });
const inboxOf = (device: Device, aboutId: string) =>
  device.client.list("notification").filter(({ data }) => data.aboutId === aboutId);

describe("texts", () => {
  it("come back exactly as they were, whatever is in them", async () => {
    const task = await call("create_task", { title: "Paint" });
    const markdown = `# All of it

See [Paint](unite:task/${task.id}) with [Ben](unite:member/${ben.actor.id}).

<details>
<summary>More **here**</summary>

Inside [Paint](unite:task/${task.id}).

- One
  - Two

> [!NOTE] 🔥 red
> Careful
>
> - Hot
> - [ ] Check

<details>
<summary>Deeper</summary>

End

</details>

</details>

> [!NOTE] 💡 blue
> First
>
> Second`;
    const { id } = await call("create_document", { title: "One", markdown });
    const first = await textOf(id);
    expect(first).toContain(`[Paint](unite:task/${task.id})`);
    expect(first).toContain("[!NOTE] 🔥 red");
    expect(first).toContain("<summary>Deeper</summary>");
    const copy = await call("create_document", { title: "Two", markdown: first });
    expect(await textOf(copy.id)).toBe(first);
    const third = await call("create_document", {
      title: "Three",
      markdown: await textOf(copy.id),
    });
    expect(await textOf(third.id)).toBe(first);
  });

  it("show the title something has now, and are not outdated by that", async () => {
    const task = await call("create_task", { title: "Before" });
    const { id } = await call("create_document", {
      title: "Names it",
      markdown: `About [anything](unite:task/${task.id})`,
    });
    const [block] = await blocksOf(id);
    expect(block?.markdown).toContain("[Before]");
    await call("update_task", { id: task.id, title: "After" });
    expect(await textOf(id)).toBe(`About [After](unite:task/${task.id})`);
    const { blockId, revision } = { blockId: block?.id, revision: block?.revision };
    await call("edit_text", {
      id,
      changes: [{ action: "replace", blockId, revision, markdown: "Still works" }],
    });
    expect(await textOf(id)).toBe("Still works");
  });

  it("leave everything next to a change as it is", async () => {
    const markdown =
      "Change me\n\n<details>\n<summary>Toggle</summary>\n\nInside\n\n</details>\n\n> [!NOTE] 🧊 gray\n> Cold";
    const { id } = await call("create_document", { title: "Neighbours", markdown });
    const [first, ...others] = await blocksOf(id);
    expect(others).toHaveLength(2);
    await call("edit_text", {
      id,
      changes: [
        { action: "replace", blockId: first?.id, revision: first?.revision, markdown: "Changed" },
      ],
    });
    const [changed, ...after] = await blocksOf(id);
    expect(changed?.markdown).toBe("Changed");
    expect(after).toEqual(others);
  });

  it("connect themselves with what they name, for as long as they do", async () => {
    const task = await call("create_task", { title: "Named" });
    const { id } = await call("create_document", {
      title: "Names",
      markdown: `One [x](unite:task/${task.id})\n\nTwo [x](unite:task/${task.id})`,
    });
    const own = await call<Entity<"reference">>("create_reference", { fromId: id, toId: task.id });
    const kinds = async () => (await linksOf(task.id)).map(({ data }) => data.kind).sort();
    expect(await kinds()).toEqual(["mentioned", "related"]);
    const [one, two] = await blocksOf(id);
    const remove = (block?: Block) => ({
      action: "delete",
      blockId: block?.id,
      revision: block?.revision,
    });
    await call("edit_text", { id, changes: [remove(one)] });
    expect(await kinds()).toEqual(["mentioned", "related"]);
    const [mentioned] = (await linksOf(task.id)).filter(({ data }) => data.kind === "mentioned");
    await expect(call("delete", { type: "reference", id: mentioned?.id })).rejects.toThrow(
      "follows from the text",
    );
    await call("edit_text", { id, changes: [remove(two)] });
    expect(await linksOf(task.id)).toMatchObject([{ id: own.id }]);
    await expect(
      call("create_reference", { fromId: id, toId: task.id, kind: "mentioned" }),
    ).rejects.toThrow("Mention it in the text");
    // An earlier version brings the names back, and with them the connection.
    await workspace.sql.query(
      "update entity_version set ended_at = ended_at - interval '1 hour', started_at = started_at - interval '1 hour' where entity_id = $1",
      [id],
    );
    await append(id, `Again [x](unite:task/${task.id})`);
    const [named] = await call<EntityVersion[]>("history", { id });
    await workspace.sql.query(
      "update entity_version set ended_at = ended_at - interval '1 hour', started_at = started_at - interval '1 hour' where entity_id = $1",
      [id],
    );
    const last = (await blocksOf(id)).at(-1);
    await call("edit_text", { id, changes: [remove(last)] });
    expect(await kinds()).toEqual(["related"]);
    await call("restore", { type: "document", id, version: named?.version });
    expect(await kinds()).toEqual(["mentioned", "related"]);
    await settle();
    const seen = b.client.list("reference").filter(({ data }) => data.toId === task.id);
    expect(seen).toHaveLength(2);
  });

  it("survive when what they name goes, and do not name what does not exist", async () => {
    const task = await call("create_task", { title: "Short life" });
    const { id } = await call("create_document", {
      title: "Stays",
      markdown: `[x](unite:task/${task.id}) and [Nobody](unite:task/${randomUUID()})`,
    });
    expect(await linksOf(id)).toHaveLength(1);
    await call("delete", { type: "task", id: task.id });
    expect(await linksOf(id)).toEqual([]);
    expect(await textOf(id)).toContain("[Short life]");
    await append(id, `More [x](unite:task/${task.id})`);
    expect(await linksOf(id)).toEqual([]);
    await call("restore", { type: "task", id: task.id, version: 1 });
    expect(await linksOf(id)).toHaveLength(1);
    await call("delete", { type: "task", id: task.id });
    await call("erase", { type: "task", id: task.id });
    expect(await textOf(id)).toContain("[Short life]");
  });

  it("tell people that they are named, once, and not if it comes from elsewhere", async () => {
    const name = `[Ben](unite:member/${ben.actor.id})`;
    const { id } = await call("create_document", { title: "Calls Ben", markdown: name });
    await eventually(() =>
      expect(inboxOf(b, id)).toMatchObject([{ data: { reason: "mentioned", commentId: null } }]),
    );
    await append(id, `Again ${name}`);
    const old = await call("create_document", {
      title: "Imported",
      markdown: name,
      createdAt: "2024-01-01",
    });
    const run = await call<{ id: string }[]>("create_many", {
      importId: "quiet",
      records: [{ type: "document", data: { title: "Imported as well" }, markdown: name }],
    });
    await settle();
    expect(inboxOf(b, id)).toHaveLength(1);
    for (const each of [old.id, run[0]?.id ?? ""]) expect(inboxOf(b, each)).toEqual([]);
  });
});

describe("meetings", () => {
  const meet = (more: object = {}) =>
    call<Entity<"meeting">>("create_meeting", { title: "Weekly", ...more });
  const said = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      at: index * 5,
      speaker: `Speaker ${(index % 3) + 1}`,
      text: `Sentence number ${index}`,
    }));

  it("have three texts, and need no time", async () => {
    const { id } = await meet({
      on: "2024-02-01",
      type: "daily",
      preparation: "- [ ] First point",
      markdown: "Notes",
    });
    await append(id, "It is decided", { part: "result" });
    expect((await blocksOf(id)).map(({ part, markdown }) => [part, markdown])).toEqual([
      ["preparation", "* [ ] First point"],
      ["notes", "Notes"],
      ["result", "It is decided"],
    ]);
    const task = await call("create_task", { title: "Has one" });
    await expect(append(task.id, "x", { part: "result" })).rejects.toThrow("has no result");
    // As soon as there is a time, the day follows from it.
    const timed = await call<Entity<"meeting">>("update_meeting", {
      id,
      startsAt: "2024-02-01T10:00:00Z",
    });
    expect(timed.data).toMatchObject({ on: null, startsAt: "2024-02-01T10:00:00.000Z" });
    await settle();
    expect(a.client.get(id)?.data).toEqual(timed.data);
  });

  it("keep what was said apart, and find it again", async () => {
    const { id: meetingId } = await meet();
    const all = said(1_000);
    all[201] = { at: 1_005, speaker: "Speaker 1", text: "We should buy a zeppelin" };
    const send = (from: number, to: number, after: number) =>
      call<{ total: number }>("append_transcript", {
        meetingId,
        utterances: all.slice(from, to),
        after,
      });
    await send(0, 500, 0);
    await expect(send(0, 500, 0)).rejects.toThrow("There are 500");
    expect(await send(500, 1_000, 500)).toMatchObject({ total: 1_000 });

    const meeting = await call<object>("get", { id: meetingId });
    expect(meeting).toMatchObject({ transcript: { utterances: 1_000 } });
    expect(JSON.stringify(meeting)).not.toContain("zeppelin");
    type Page = { utterances: Utterance[]; found: number; nextOffset?: number };
    const read = (args: object) => call<Page>("read_transcript", { meetingId, ...args });
    expect(await read({ text: "ZEPPELIN" })).toMatchObject({
      found: 1,
      utterances: [{ at: 1_005 }],
    });
    expect((await read({ from: 1_000, to: 1_010 })).utterances.map(({ at }) => at)).toEqual([
      1_000, 1_005, 1_010,
    ]);
    const first = await read({});
    expect(first.nextOffset).toBeLessThan(1_000);
    expect(JSON.stringify(first).length).toBeLessThan(80_000);

    await eventually(async () => {
      const { matches } = await a.client.search("zeppelin");
      expect(matches).toMatchObject([
        { type: "transcript", title: "Weekly", targetId: meetingId, at: 1_005 },
      ]);
    });
    const found = await call<SearchResult>("search", { text: "zeppelin" });
    expect(found.matches[0]).toMatchObject({ targetId: meetingId, at: 1_005 });
    // Without a connection as well.
    await settle();
    b.goOffline();
    const offline = await b.client.search("zeppelin");
    expect(offline).toMatchObject({ offline: true, matches: [{ targetId: meetingId, at: 1_005 }] });
    b.goOnline();
    await settle();
  });

  it("let somebody correct who spoke, and take out what is private for good", async () => {
    const { id: meetingId } = await meet();
    const contact = await call("create_contact", { name: "Mia" });
    const attendee = await call("create_attendee", { meetingId, contactId: contact.id });
    const utterances = [...said(6), { at: null, text: "My password is hunter2" }];
    const { transcriptId } = await call<{ transcriptId: string }>("append_transcript", {
      meetingId,
      utterances,
    });
    await settle();
    const read = async () =>
      (await call<{ utterances: Utterance[] }>("read_transcript", { meetingId })).utterances;
    expect((await read()).at(-1)).toMatchObject({ at: null, speaker: "" });
    const secret = (await read()).at(-1);
    await expect(
      call("correct_transcript", {
        meetingId,
        speakers: [{ from: "Speaker 1", attendeeId: contact.id }],
      }),
    ).rejects.toThrow("not of this meeting");
    expect(
      await call("correct_transcript", {
        meetingId,
        speakers: [{ from: "Speaker 1", speaker: "Mia", attendeeId: attendee.id }],
        utterances: [{ id: secret?.id, text: "[private, left out]" }],
      }),
    ).toEqual({ changed: 3 });
    const now = await read();
    expect(
      now.filter(({ speaker }) => speaker === "Mia").map(({ attendeeId }) => attendeeId),
    ).toEqual([attendee.id, attendee.id]);
    expect(now.at(-1)?.text).toBe("[private, left out]");
    await settle();
    // Not in the history, not in the search, and on no device.
    await eventually(async () => {
      const { rows: tables } = await workspace.sql.query(
        "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
      );
      for (const { table_name: table } of tables) {
        const { rows } = await workspace.sql.query(
          `select from "${table}" t where t::text like '%hunter2%' or t::text like $1`,
          [`%${Buffer.from("hunter2").toString("hex")}%`],
        );
        expect(rows, table).toHaveLength(0);
      }
    }, 5_000);
    for (const { client } of [a, b]) {
      const body = await client.openBody("transcript", transcriptId);
      expect(Buffer.from(Y.encodeStateAsUpdate(body.doc)).toString("latin1")).not.toContain(
        "hunter2",
      );
      expect(body.doc.getArray(UTTERANCES).length).toBe(7);
      body.close();
    }
    // The transcript can go without the meeting.
    await call("delete", { type: "transcript", id: transcriptId });
    expect(await call("get", { id: meetingId })).toMatchObject({ deleted: false });
    expect(await read()).toEqual([]);
  });

  it("have a name of their own where they came from", async () => {
    const { id: meetingId } = await meet({});
    const from = { externalId: `recording-${meetingId}`, importId: "recordings" };
    const say = (text: string, more = {}) =>
      call<{ transcriptId: string }>("append_transcript", {
        meetingId,
        utterances: [{ text }],
        ...more,
      });
    const { transcriptId } = await say("One", from);
    expect(await call("get", { id: transcriptId })).toMatchObject(from);
    // Also if it only gets one later.
    const later = `${from.externalId}-later`;
    await say("Two", { externalId: later });
    expect(await call("get", { id: transcriptId })).toMatchObject({ ...from, externalId: later });
  });
});

describe("places in a recording", () => {
  it("mean one place, also with a second recording", async () => {
    const { id: meetingId } = await call("create_meeting", { title: "Recorded" });
    const say = (at: number[], more = {}) =>
      call<{ note?: string }>("append_transcript", {
        meetingId,
        utterances: at.map((each) => ({ at: each, text: `At ${each}` })),
        ...more,
      });
    const read = async () => {
      const { utterances } = await call<{ utterances: { id: string; at: number }[] }>(
        "read_transcript",
        { meetingId },
      );
      return utterances;
    };
    expect((await say([0, 600])).note).toBeUndefined();
    expect((await say([0, 5.5], { shift: 700 })).note).toBeUndefined();
    expect((await say([0, 10])).note).toContain("shift");
    const all = await read();
    expect(all.map(({ at }) => at)).toEqual([0, 600, 700, 705.5, 0, 10]);
    const fromId = all[4]?.id;
    await expect(
      call("correct_transcript", { meetingId, shift: { fromId, by: -5 } }),
    ).rejects.toThrow("Nothing was written");
    await call("correct_transcript", { meetingId, shift: { fromId, by: 800 } });
    expect((await read()).map(({ at }) => at)).toEqual([0, 600, 700, 705.5, 800, 810]);
  });

  it("can be several of a statement, and one of an idea", async () => {
    const { id: meetingId } = await call("create_meeting", { title: "Recorded" });
    const { id } = await call("create_feedback", {
      statement: "Too slow",
      meetingId,
      at: 60,
      alsoAt: [90, 4_283],
    });
    expect(await call("get", { id })).toMatchObject({ data: { at: 60, alsoAt: [90, 4_283] } });
    await expect(call("update_feedback", { id, alsoAt: [-1] })).rejects.toThrow();
    const idea = await call("create_idea", { title: "Faster" });
    const link = await call("create_reference", {
      fromId: idea.id,
      toId: meetingId,
      kind: "source",
      at: 90,
    });
    await call("update_reference", { id: link.id, at: 95 });
    expect(await call("get", { id: link.id })).toMatchObject({ data: { at: 95 } });
  });

  it("and what came from elsewhere can be named in a text by its name there", async () => {
    const externalId = `named-${randomUUID()}`;
    const { id: taskId } = await call("create_task", { title: "Named", externalId });
    const { id } = await call("create_document", { title: "Text" });
    await call("edit_text", {
      id,
      changes: [{ action: "append", markdown: `See [it](unite:task/$${externalId}).` }],
    });
    const { blocks } = await call<{ blocks: { markdown: string }[] }>("get", { id });
    expect(JSON.stringify(blocks)).toContain(`unite:task/${taskId}`);
  });
});

describe("times in a text", () => {
  it("are found alone, beyond an hour, and several at once", () => {
    const text =
      "So [16:45], so [1:11:23, 1:21:49] and [05:00–06:10], not 16:45, [1:99] or [a, 1:00]";
    expect(findTimes(text).map(({ start, end, at }) => [text.slice(start, end), at])).toEqual([
      ["[16:45]", 1_005],
      ["1:11:23", 4_283],
      ["1:21:49", 4_909],
      ["05:00", 300],
      ["06:10", 370],
    ]);
  });
});

describe("rules of the work", () => {
  it("nothing leaves the inbox without somebody responsible", async () => {
    const { id } = await call("create_task", { title: "Whose?" });
    await expect(call("update_task", { id, status: "next" })).rejects.toThrow("assigneeId");
    await expect(call("create_task", { title: "x", status: "waiting" })).rejects.toThrow(
      "assigneeId",
    );
    await call("update_task", { id, status: "next", assigneeId: ben.actor.id });
    await expect(call("update_task", { id, assigneeId: null })).rejects.toThrow("assigneeId");
    await call("update_task", { id, status: "inbox", assigneeId: null });
    // Only what was finished elsewhere long ago may have nobody.
    const createdAt = "2024-01-01";
    const old = await call("create_task", { title: "Old", status: "done", createdAt });
    await call("update_task", { id: old.id, title: "Old, but with a better title" });
    await expect(
      call("create_task", { title: "Old and open", status: "next", createdAt }),
    ).rejects.toThrow("assigneeId");
  });

  it("nothing is lost without a reason", async () => {
    const { id } = await call("create_opportunity", { name: "Deal" });
    await expect(call("update_opportunity", { id, stage: "lost" })).rejects.toThrow("lostReason");
    await call("update_opportunity", { id, stage: "lost", lostReason: "No budget" });
    await expect(call("update_opportunity", { id, lostReason: " " })).rejects.toThrow("lostReason");
  });

  it("what was from before the rules can still be changed", async () => {
    const { id } = await call("create_task", { title: "From before" });
    await workspace.sql.query("update task set status = 'next' where id = $1", [id]);
    expect(await call("update_task", { id, title: "Renamed" })).toMatchObject({
      data: { title: "Renamed", status: "next", assigneeId: null },
    });
  });

  it("an idea is accepted once it leads somewhere", async () => {
    const idea = await call("create_idea", { title: "Export" });
    const accept = () => call("update_idea", { id: idea.id, status: "accepted" });
    await expect(accept()).rejects.toThrow("project or a task");
    const project = await call("create_project", { name: "Build it" });
    await call("create_reference", { fromId: project.id, toId: idea.id, kind: "source" });
    expect(await accept()).toMatchObject({ data: { status: "accepted" } });
    const other = await call("create_idea", { title: "Import" });
    await call("create_task", { title: "Try it", aboutId: other.id });
    await call("update_idea", { id: other.id, status: "accepted" });
  });

  it("feedback can be made from a place in a meeting, and leads to ideas", async () => {
    const company = await call("create_company", { name: "Example" });
    const meeting = await call("create_meeting", { title: "Visit", companyId: company.id });
    const idea = await call("create_idea", { title: "Shortcuts" });
    const feedback = await call<Entity<"feedback">>("create_feedback", {
      statement: "Too many clicks",
      companyId: company.id,
      meetingId: meeting.id,
      at: 1_005,
    });
    await call("create_reference", { fromId: feedback.id, toId: idea.id });
    expect(await call("find", { type: "feedback", linkedTo: company.id })).toHaveLength(1);
    expect(await call("find", { type: "feedback", linkedTo: meeting.id })).toHaveLength(1);
    await call("delete", { type: "meeting", id: meeting.id });
    await call("erase", { type: "meeting", id: meeting.id });
    expect(await call("get", { id: feedback.id })).toMatchObject({ data: { meetingId: null } });
  });

  it("people in an opportunity go with it, and not without a trace of who added them", async () => {
    const opportunity = await call("create_opportunity", { name: "Large" });
    const contact = await call("create_contact", { name: "Mia" });
    const { id } = await call("create_opportunity_contact", {
      opportunityId: opportunity.id,
      contactId: contact.id,
      roles: ["decider", "champion", "decider"],
    });
    expect(await call("get", { id })).toMatchObject({ data: { roles: ["champion", "decider"] } });
    await call("delete", { type: "opportunity", id: opportunity.id });
    expect(await call("get", { id })).toMatchObject({ deleted: true });
    expect(await call("get", { id: contact.id })).toMatchObject({ deleted: false });
  });

  it("removes an import in several steps if it is large", async () => {
    const sync = workspace.app.get(SyncService);
    const importId = "large";
    for (let round = 0; round < 5; round++) {
      await call("create_many", {
        importId,
        records: Array.from({ length: 50 }, (_, index) => ({
          type: "company",
          data: { name: `Large ${round}-${index}` },
        })),
      });
    }
    expect(await sync.removeImport(anna.actor, importId)).toBe(250);
  });
});
