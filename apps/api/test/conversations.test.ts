import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  type EntityDataByType,
  isUnread,
  type Mutation,
  type PullResponse,
} from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ActorsService } from "../src/actors/actors.service.js";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let carla: Member;
let a: Device;
let b: Device;
/** Of somebody who is not part of the conversations, unless a test says so. */
let c: Device;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  carla = await workspace.addMember("human", "Carla");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, ben);
  c = await Device.start(workspace.url, carla);
});

afterAll(async () => {
  for (const device of [a, b, c]) device.crash();
  await workspace.stop();
});

const settle = (...devices: Device[]) =>
  haveSettled(workspace, devices.length ? devices : [a, b, c]);
const file = (name: string, text: string) => new File([text], name, { type: "text/plain" });
const ask = (member: Pick<Member, "token">, path: string) =>
  fetch(`${workspace.url}/api/${path}`, {
    headers: { authorization: `Bearer ${member.token}` },
  });
const push = async (member: Member, mutation: object) => {
  const [result] = await workspace.app
    .get(SyncService)
    .push(member.actor.id, [{ id: randomUUID(), ...mutation } as { id: string }]);
  return result?.status === "rejected" ? result.reason : "applied";
};

async function pullAll(member: Pick<Member, "token">) {
  const pages: PullResponse[] = [];
  for (let cursor = 0, more = true; more; ) {
    const page = (await (await ask(member, `sync/pull?cursor=${cursor}`)).json()) as PullResponse;
    pages.push(page);
    ({ cursor, more } = page);
  }
  return pages;
}

async function openMcp(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport as Parameters<typeof client.connect>[0]);
  return {
    close: () => client.close(),
    /** The answer as text, also if it is an error. */
    use: async (name: string, args: object = {}) => {
      const { content } = await client.callTool({ name, arguments: { ...args } });
      return (content as { text?: string }[]).map(({ text }) => text).join();
    },
  };
}

/** Between Anna and Ben, with something of everything in it. */
async function secretTalk(word: string) {
  const conversationId = await a.client.create("conversation", { name: `${word} name` });
  const participantId = await a.client.create("participant", {
    conversationId,
    actorId: ben.actor.id,
  });
  const messageId = await a.client.create("message", { conversationId, body: `${word} @Ben` });
  const fileId = await a.client.addFile(file(`${word}.txt`, `${word} content`), messageId);
  const commentId = await a.client.create("comment", { targetId: fileId, body: `${word} note` });
  await a.client.update("message", messageId, { body: `${word} edited @Ben` });
  await settle();
  await eventually(() => expect(b.client.get(fileId)?.content?.state).toBe("done"));
  const ids = { conversationId, participantId, messageId, fileId, commentId };
  return { ...ids, all: Object.values(ids) };
}

describe("a conversation", () => {
  it("reaches those who take part, and nobody else in any way", async () => {
    const word = "xylophon";
    const talk = await secretTalk(word);
    for (const { client } of [a, b]) {
      for (const id of talk.all) expect(client.get(id), id).toBeDefined();
      // Whoever starts it takes part without saying so.
      const people = client
        .list("participant")
        .filter(({ data }) => data.conversationId === talk.conversationId);
      expect(people.map(({ data }) => data.actorId).sort()).toEqual(
        [anna.actor.id, ben.actor.id].sort(),
      );
    }
    const found = async (member: Member) =>
      (await ask(member, `search?${new URLSearchParams({ text: word })}`)).text();
    await eventually(async () => expect((await found(ben)).split(talk.fileId)).toHaveLength(2 + 1));

    const actors = workspace.app.get(ActorsService);
    const helper = await actors.createAgent("Claude", carla.actor.id);
    const stranger = await workspace.addMember("agent", "Robot");
    for (const outsider of [carla, helper, stranger]) {
      expect(JSON.stringify(await pullAll(outsider))).not.toContain(word);
      expect(await found(outsider)).toBe('{"matches":[]}');
      for (const id of talk.all) {
        expect(await (await ask(outsider, `entities/${id}/history`)).json()).toEqual([]);
        expect((await ask(outsider, `entities/${id}/history/1`)).status).toBe(404);
      }
      expect((await ask(outsider, `files/${talk.fileId}/content`)).status).toBe(404);
      expect((await ask(outsider, `files/${talk.fileId}/preview`)).status).toBe(404);
    }
    expect((await ask(ben, `files/${talk.fileId}/content`)).status).toBe(200);
    expect(await (await ask(ben, `entities/${talk.messageId}/history`)).json()).toHaveLength(2);
    expect((await ask(ben, `entities/${talk.messageId}/history/1`)).status).toBe(200);
    expect(await c.contents()).not.toContain(word);

    for (const outsider of [helper, stranger]) {
      const { use, close } = await openMcp(outsider.token);
      const answers: string[] = [];
      for (const type of ["conversation", "participant", "message", "file", "comment"]) {
        for (const trash of [false, true]) answers.push(await use("find", { type, trash }));
        answers.push(await use("find", { type, linkedTo: talk.conversationId }));
        answers.push(await use("find", { type, linkedTo: talk.messageId }));
      }
      answers.push(await use("search", { text: word }), await use("inbox"));
      for (const id of talk.all) {
        for (const tool of ["get", "history", "read_file"]) answers.push(await use(tool, { id }));
        answers.push(await use("compare", { id, version: 1 }));
      }
      const download = JSON.parse(await use("create_download", { ids: talk.all }));
      expect(download).toMatchObject({ files: [], missing: talk.all });
      expect(answers.join("\n")).not.toContain(word);
      expect(answers.join("\n")).not.toContain(talk.conversationId);
      await close();
    }
  });

  it("cannot be changed from outside, nor drawn into the open", async () => {
    const talk = await secretTalk("fagott");
    const { conversationId, participantId, messageId, fileId, commentId } = talk;
    const outsider = carla.actor.id;
    const attempts: [string, string, object][] = [
      ["message", "update", { entityId: messageId, data: { body: "Changed" } }],
      ["message", "delete", { entityId: messageId }],
      ["message", "restore", { entityId: messageId, version: 1 }],
      ["conversation", "delete", { entityId: conversationId }],
      ["conversation", "update", { entityId: conversationId, data: { name: "Mine" } }],
      ["participant", "delete", { entityId: participantId }],
      ["comment", "update", { entityId: commentId, data: { resolvedAt: null } }],
      ["file", "update", { entityId: fileId, data: { name: "x" } }],
      ["participant", "create", { data: { conversationId, actorId: outsider } }],
      ["message", "create", { data: { conversationId, body: "Let me in" } }],
      ["comment", "create", { data: { targetId: fileId, body: "Let me in" } }],
    ];
    for (const [type, op, rest] of attempts) {
      const mutation = { type, op, entityId: randomUUID(), ...rest };
      expect(await push(carla, mutation), `${op} ${type}`).toMatch(/record does not exist/);
    }

    // Those inside cannot do it by accident either.
    const task = await a.client.create("task", { title: "Public" });
    const open = await a.client.addFile(file("open.txt", "open"), task);
    await settle();
    const move = (id: string, targetId: string | null) =>
      push(anna, { type: "file", op: "update", entityId: id, data: { targetId } });
    expect(await move(fileId, task)).toContain("cannot move in or out");
    expect(await move(open, messageId)).toContain("cannot move in or out");
    // Taken off the message, it still belongs to the conversation.
    expect(await move(fileId, null)).toBe("applied");
    await settle();
    expect(b.client.get(fileId)).toBeDefined();
    expect(c.client.get(fileId)).toBeUndefined();

    const other = await a.client.create("conversation", {});
    const strange = await a.client.create("message", { conversationId: other, body: "Elsewhere" });
    await settle();
    const reply = { conversationId, body: "Mixed up", replyToId: strange };
    expect(
      await push(anna, { type: "message", op: "create", entityId: randomUUID(), data: reply }),
    ).toContain("different conversations");
    await expect(
      workspace.sql.query("update entity set audience = null where id = $1", [messageId]),
    ).rejects.toThrow("entity_private");
    await expect(
      workspace.sql.query("update entity set audience = $1 where id = $2", [other, task]),
    ).rejects.toThrow("entity_private");
  });

  it("keeps everyone's own words and reading to themselves", async () => {
    const { conversationId, participantId, messageId } = await secretTalk("oboe");
    const words = { type: "message", op: "update", entityId: messageId, data: { body: "Not me" } };
    expect(await push(ben, words)).toContain("Only whoever wrote");
    expect(await push(ben, { ...words, op: "restore", data: undefined, version: 1 })).not.toBe(
      "applied",
    );
    const agent = await workspace.app.get(ActorsService).createAgent("Claude", anna.actor.id);
    expect(await push(agent as Member, { ...words, data: { body: "For Anna" } })).toBe("applied");

    const message = () => b.client.get(messageId);
    const own = () => b.client.get(participantId)?.data as EntityDataByType["participant"];
    await settle();
    expect(isUnread(message() as never, own())).toBe(true);
    const readAt = message()?.createdAt ?? "";
    await b.client.update("participant", participantId, { readAt });
    await settle();
    expect(isUnread(message() as never, own())).toBe(false);
    expect(a.client.get(participantId)?.data).toMatchObject({ readAt });
    // Another device of Ben's was offline and has seen less.
    const readBefore = { data: { readAt: "2020-01-01T00:00:00.000Z" } };
    const reading = { type: "participant", op: "update", entityId: participantId };
    expect(await push(ben, { ...reading, ...readBefore })).toBe("applied");
    expect(await push(anna, { ...reading, data: { readAt: null } })).toContain("Only they know");
    await settle();
    expect(own().readAt).toBe(readAt);
    // None of that is worth an entry in the history.
    const history = await (await ask(ben, `entities/${participantId}/history`)).json();
    expect(history).toHaveLength(1);
    expect(b.client.get(conversationId)?.version).toBe(1);
  });

  it("tells only those who take part that they were mentioned", async () => {
    const { conversationId, messageId } = await secretTalk("harfe");
    const news = ({ client }: Device) =>
      client.list("notification").filter(({ data }) => data.aboutId === conversationId);
    expect(news(b)).toMatchObject([{ data: { reason: "mentioned", commentId: messageId } }]);
    await a.client.create("message", { conversationId, body: "@Carla knows nothing, @claude" });
    await a.client.create("message", { conversationId, body: "Just talking" });
    await settle();
    expect(news(b)).toHaveLength(1);
    expect(news(c)).toEqual([]);
    const { rows } = await workspace.sql.query("select from notification where recipient_id = $1", [
      carla.actor.id,
    ]);
    expect(rows).toHaveLength(0);
    // Anna has not connected a Claude that could be called.
    expect((await workspace.sql.query("select from agent_request")).rows).toHaveLength(0);
  });

  it("does not show others who is looking at it", async () => {
    const { conversationId } = await secretTalk("tuba");
    const task = await a.client.create("task", { title: "For all to see" });
    await settle();
    const seenBy = (device: Device) =>
      device.client.presence.find(({ actorId }) => actorId === anna.actor.id)?.focus;
    const all: unknown[] = [];
    const stop = c.client.watch("presence", () => all.push(seenBy(c)));
    a.client.setPlace("messages");
    a.client.setFocus({ entityId: conversationId, field: "name", activity: "editing" });
    await eventually(() => expect(seenBy(b)?.entityId).toBe(conversationId));
    // That somebody has their messages open is no secret. What they have open there is.
    await eventually(() =>
      expect(c.client.presenceIn("messages")).toMatchObject([{ focus: null }]),
    );
    const late = await Device.start(workspace.url, carla);
    await eventually(() => expect(late.client.presence.length).toBeGreaterThan(2));
    expect(seenBy(late)).toBeNull();
    late.crash();
    a.client.setFocus({ entityId: task, field: null, activity: "viewing" });
    await eventually(() => expect(seenBy(c)?.entityId).toBe(task));
    stop();
    expect(JSON.stringify(all)).not.toContain(conversationId);
    // Somebody who knows the id cannot pretend to be there.
    c.client.setFocus({ entityId: conversationId, field: null, activity: "viewing" });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(b.client.presenceAt(conversationId)).toEqual([]);
    // A place is only ever the name of a part of the app.
    a.client.setPlace(conversationId);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(JSON.stringify(c.client.presence)).not.toContain(conversationId);
    a.client.setPlace(null);
    c.client.setFocus(null);
    a.client.setFocus(null);
  });

  it("shows where somebody is in something that was just created", async () => {
    a.goOffline();
    const id = await a.client.create("task", { title: "Brand new" });
    a.client.setFocus({ entityId: id, field: "title", activity: "editing" });
    a.goOnline();
    await eventually(() => expect(b.client.presenceAt(id, "title")).toHaveLength(1));
    a.client.setFocus(null);
  });
});

describe("coming and going", () => {
  const add = (conversationId: string, member: Member) =>
    a.client.create("participant", { conversationId, actorId: member.actor.id });

  it("brings all of it, and takes all of it off the devices again", async () => {
    const talk = await secretTalk("klarinette");
    const offline = await Device.start(workspace.url, carla);
    const participation = await add(talk.conversationId, carla);
    await settle(a, b, c, offline);
    for (const id of talk.all) expect(c.client.get(id), id).toBeDefined();
    expect(await (await c.openFile(talk.fileId))?.text()).toBe("klarinette content");
    await a.client.create("message", { conversationId: talk.conversationId, body: "@Carla hi" });
    await settle(a, b, c, offline);
    expect(c.client.list("notification")).toHaveLength(1);

    offline.goOffline();
    await offline.client.create("message", {
      conversationId: talk.conversationId,
      body: "Too late",
    });
    await c.client.delete("participant", participation);
    await settle();
    expect(await c.contents()).not.toContain("klarinette");
    expect(c.client.list("notification")).toEqual([]);
    for (const id of talk.all) expect(b.client.get(id), id).toBeDefined();
    expect((await ask(carla, `files/${talk.fileId}/content`)).status).toBe(404);

    // What is said from now on does not come either, and neither does what the other device wrote.
    await a.client.create("message", { conversationId: talk.conversationId, body: "klarinette 2" });
    offline.goOnline();
    await eventually(() => expect(offline.client.rejected).toHaveLength(1));
    expect(offline.client.rejected[0]?.reason).toBe("A linked record does not exist");
    await settle();
    expect(offline.client.get(talk.messageId)).toBeUndefined();
    expect(JSON.stringify(await pullAll(carla))).not.toContain("klarinette");
    offline.crash();

    // Back again, with everything that was said meanwhile.
    const again = await add(talk.conversationId, carla);
    await settle();
    expect(again).not.toBe(participation);
    expect(JSON.stringify(await c.contents())).toContain("klarinette 2");
    expect(b.client.get(participation)).toBeUndefined();
  });

  it("also takes it off the devices of whoever an import had added", async () => {
    const talk = await secretTalk("fagott");
    const sync = workspace.app.get(SyncService);
    const change = {
      id: randomUUID(),
      op: "create",
      type: "participant",
      entityId: randomUUID(),
      data: { conversationId: talk.conversationId, actorId: carla.actor.id },
      origin: { importId: "people" },
    } as Mutation;
    expect(await sync.push(anna.actor.id, [change])).toMatchObject([{ status: "applied" }]);
    await settle();
    expect(c.client.get(talk.messageId)).toBeDefined();
    expect(await sync.removeImport(anna.actor, "people")).toBe(1);
    await settle();
    expect(await c.contents()).not.toContain("fagott");
    expect(b.client.get(talk.messageId)).toBeDefined();
  });

  it("is not named in a text that everybody can read", async () => {
    const talk = await secretTalk("oboe");
    const { use, close } = await openMcp(anna.token);
    const markdown = `See [there](unite:message/${talk.messageId}).`;
    const { id } = JSON.parse(await use("create_document", { title: "Open", markdown }));
    const text = await use("get", { id });
    expect(text).toContain("[there]");
    expect(text).not.toContain("oboe");
    await close();
  });

  it("puts up with two people adding the same one", async () => {
    const { conversationId } = await secretTalk("posaune");
    a.goOffline();
    b.goOffline();
    const actorId = carla.actor.id;
    const ids = [
      await a.client.create("participant", { conversationId, actorId }),
      await b.client.create("participant", { conversationId, actorId }),
    ];
    a.goOnline();
    b.goOnline();
    await settle();
    const left = ids.filter((id) => a.client.get(id));
    expect(left).toHaveLength(1);
    expect(ids.filter((id) => b.client.get(id))).toEqual(left);
    // So that leaving once is enough.
    await b.client.delete("participant", left[0] ?? "");
    await settle();
    expect(c.client.get(conversationId)).toBeUndefined();
    // Somebody else brings them back by undoing that, but not twice.
    await a.client.restore("participant", left[0] ?? "", 2);
    await settle();
    expect(c.client.get(conversationId)).toBeDefined();
  });

  it("belongs to a person and not to their agent", async () => {
    const actors = workspace.app.get(ActorsService);
    const agent = await actors.createAgent("Claude", ben.actor.id);
    const { conversationId } = await secretTalk("geige");
    const joining = {
      type: "participant",
      op: "create",
      entityId: randomUUID(),
      data: { conversationId, actorId: agent.actor.id },
    };
    expect(await push(anna, joining)).toContain("through the person it works for");
    const { use, close } = await openMcp(agent.token);
    expect(await use("find", { type: "message", linkedTo: conversationId })).toContain("geige");
    // It speaks for Ben, and what it starts is his.
    const made = JSON.parse(await use("create_conversation", { name: "By Claude" }));
    await use("create_message", { conversationId: made.id, body: "Hello" });
    await settle();
    expect(b.client.get(made.id)?.data).toMatchObject({ name: "By Claude" });
    expect(a.client.get(made.id)).toBeUndefined();
    await close();
  });

  it("goes to the trash with all of it, and comes back for those who were in it", async () => {
    const talk = await secretTalk("trompete");
    const gone = await add(talk.conversationId, carla);
    await a.client.delete("participant", gone);
    await settle();
    await b.client.delete("conversation", talk.conversationId);
    await settle();
    for (const { client } of [a, b]) {
      expect(client.get(talk.messageId)).toBeUndefined();
      expect(client.trash.some(({ id }) => id === talk.conversationId)).toBe(true);
    }
    expect(JSON.stringify(await pullAll(carla))).not.toContain("trompete");
    await a.client.restore("conversation", talk.conversationId, 2);
    await settle();
    for (const { client } of [a, b])
      for (const id of talk.all) expect(client.get(id)).toBeDefined();
    expect(c.client.get(talk.conversationId)).toBeUndefined();

    // A file that was taken off its message still goes with it, and does not come back alone.
    await a.client.update("file", talk.fileId, { targetId: null });
    await a.client.delete("conversation", talk.conversationId);
    await settle();
    expect(b.client.get(talk.fileId)).toBeUndefined();
    await b.client.restore("file", talk.fileId, 1);
    await settle();
    expect(b.client.get(talk.fileId) && b.client.get(talk.messageId)).toBeDefined();
    await a.client.delete("conversation", talk.conversationId);
    await settle();
    // Somebody is taken out of it even now.
    const erasing = { type: "participant", op: "erase", entityId: talk.participantId };
    expect(await push(anna, erasing)).toBe("applied");
    await settle();
    expect(await b.contents()).not.toContain("trompete");
    await a.client.erase("conversation", talk.conversationId);
    await settle();
    const { rows } = await workspace.sql.query("select type from entity where audience = $1", [
      talk.conversationId,
    ]);
    expect(rows).toEqual([]);
    for (const device of [a, b]) expect(await device.contents()).not.toContain("trompete");
  });

  it("ends when the last one leaves", async () => {
    const conversationId = await a.client.create("conversation", { name: "Alone" });
    await a.client.create("message", { conversationId, body: "Note to self" });
    await settle();
    const own = a.client
      .list("participant")
      .find((each) => each.data.conversationId === conversationId);
    await a.client.delete("participant", own?.id ?? "");
    await settle();
    expect(a.client.isDeleted(conversationId) || a.client.get(conversationId)).toBeFalsy();
    await workspace.sql.query(
      "update entity set deleted_at = now() - interval '31 days' where audience = $1",
      [conversationId],
    );
    while (await workspace.app.get(SyncService).eraseExpired());
    const { rows } = await workspace.sql.query("select from entity where audience = $1", [
      conversationId,
    ]);
    expect(rows).toHaveLength(0);
  });
});

describe("chaos", () => {
  const seeds = process.env.CHAOS_SEEDS?.split(",").map(Number) ?? [1, 2, 3];

  it.each(seeds)(
    "keeps every conversation with those who are in it (seed %i)",
    async (seed) => {
      let state = seed;
      const next = (limit: number) => {
        state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
        return Math.floor(state / 65_536) % limit;
      };
      const people = [anna, ben, carla];
      const all = [a, b, c, await Device.start(workspace.url, anna)];
      const pick = <T>(list: readonly T[]) => list[next(Math.max(list.length, 1))];
      for (let step = 0; step < 220; step++) {
        const device = all[next(4)] as Device;
        const { client } = device;
        const dice = next(100);
        const conversationId = pick(client.list("conversation"))?.id;
        const messageId = pick(client.list("message"))?.id;
        if (dice < 7) device.goOffline();
        else if (dice < 20) device.goOnline();
        else if (dice < 24) !device.isOffline && device.loseNextResponse();
        else if (dice < 27) {
          device.crash();
          await device.start();
        } else if (dice < 32 || !conversationId)
          await client.create("conversation", { name: `C${seed}-${step}` });
        else if (dice < 42) {
          const actorId = pick(people)?.actor.id ?? "";
          await client.create("participant", { conversationId, actorId });
        } else if (dice < 60) {
          // Says where it belongs, so that it can be recognized anywhere.
          await client.create("message", {
            conversationId,
            body: `in:${conversationId} @Anna @Ben @Carla`,
            replyToId: null,
          });
        } else if (dice < 66 && messageId)
          await client.addFile(file("f.txt", `file ${step}`), messageId);
        else if (dice < 70) {
          const targetId = pick(client.list("file"))?.id;
          if (targetId) await client.create("comment", { targetId, body: "@Carla" });
        } else if (dice < 80) {
          const participation = pick(client.list("participant"));
          if (participation) await client.delete("participant", participation.id);
        } else if (dice < 84) {
          const own = client
            .list("participant")
            .find((each) => each.data.conversationId === conversationId);
          if (own) await client.update("participant", own.id, { readAt: new Date().toISOString() });
        } else if (dice < 88) {
          const target = pick([...client.list("message"), ...client.list("conversation")]);
          if (target) await client.delete(target.type, target.id);
        } else {
          const deleted = pick(client.trash);
          if (deleted?.version && dice < 96)
            await client.restore(deleted.type, deleted.id, deleted.version);
          else if (deleted) await client.erase(deleted.type, deleted.id);
        }
        if (dice % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 10));
      }
      for (const device of all) device.goOnline();
      await eventually(() => {
        for (const { client } of all) expect(client.pendingCount).toBe(0);
      }, 20_000);
      for (const { client } of all) {
        for (const { mutation, reason } of [...client.rejected]) {
          expect(reason).toMatch(
            /was deleted|for good|Only what is in the trash|does not exist|Only they know|take part already/,
          );
          await client.dismissRejected(mutation.id);
        }
      }
      await settle(...all);

      for (const [index, device] of all.entries()) {
        const person = (people[index] ?? anna).actor.id;
        // Written down here once more, on purpose not with the code of the server.
        const { rows } = await workspace.sql.query(
          `select e.id, e.version from entity e where e.type <> 'settings' and e.deleted_at is null and
            (e.audience is null or e.audience = $1 or e.audience in (
              select conversation_id from participant p join entity pe on pe.id = p.id
              where p.actor_id = $1 and pe.deleted_at is null)) order by e.id`,
          [person],
        );
        const { client } = device;
        const seen = (
          [
            "category",
            "conversation",
            "participant",
            "message",
            "file",
            "comment",
            "notification",
            "task",
            "document",
          ] as const
        ).flatMap((type) => client.list(type).map(({ id, version }) => ({ id, version })));
        expect(seen.sort((x, y) => x.id.localeCompare(y.id))).toEqual(rows);

        const { rows: foreign } = await workspace.sql.query(
          `select id from entity c where type = 'conversation' and not exists (
            select from participant p join entity pe on pe.id = p.id
            where p.conversation_id = c.id and p.actor_id = $1
              and (pe.deleted_at is null or pe.deleted_with = c.id))`,
          [person],
        );
        const contents = await device.contents();
        for (const { id } of foreign) expect(contents).not.toContain(`in:${id}`);
      }
      const { rows: twice } = await workspace.sql.query(`
        select conversation_id, actor_id from participant join entity using (id)
        where deleted_at is null group by 1, 2 having count(*) > 1`);
      expect(twice).toEqual([]);
      const { rows: leaks } = await workspace.sql.query(`
        select n.id from notification n join entity about on about.id = n.about_id
        where about.audience is not null and not exists (select from participant p
          join entity pe on pe.id = p.id where p.conversation_id = about.audience
          and p.actor_id = n.recipient_id and (pe.deleted_at is null or pe.deleted_with = about.audience))`);
      expect(leaks).toEqual([]);
      all[3]?.crash();
      vi.restoreAllMocks();
    },
    60_000,
  );
});

describe("an id somebody chose", () => {
  it("cannot be that of a member, which is the audience of what only they can see", async () => {
    const viewId = await a.client.create("view", { title: "Only mine", link: "/tasks" });
    const taskId = await b.client.create("task", {
      title: "Private news",
      status: "next",
      assigneeId: anna.actor.id,
    });
    const inbox = () => a.client.list("notification").filter(({ data }) => data.aboutId === taskId);
    await eventually(() => expect(inbox()).toHaveLength(1));
    const newsId = inbox()[0]?.id ?? "";

    for (const type of ["conversation", "document"] as const) {
      const data = type === "conversation" ? { name: "Trap" } : { title: "Trap" };
      const change = { op: "create", type, entityId: anna.actor.id, data };
      expect(await push(carla, change), type).toBe("A record with this id already exists");
    }
    const seen = JSON.stringify((await pullAll(carla)).map(({ entities }) => entities));
    expect(seen).not.toContain(viewId);
    expect(seen).not.toContain(newsId);
  });
});

describe("a saved view", () => {
  it("belongs to one person, on all of their devices", async () => {
    const link = "/tasks?view=table&who=me";
    const id = await a.client.create("view", { title: "My table", link });
    await settle();
    expect(b.client.get(id)).toBeUndefined();
    const second = await Device.start(workspace.url, anna);
    await eventually(() =>
      expect(second.client.get(id)?.data).toEqual({ title: "My table", link }),
    );
    second.crash();
    for (const member of [ben, carla]) {
      expect(JSON.stringify(await pullAll(member))).not.toContain(id);
      expect(await (await ask(member, `entities/${id}/history`)).json()).toEqual([]);
      const change = { type: "view", entityId: id };
      expect(await push(member, { ...change, op: "update", data: { title: "Mine" } })).toBe(
        "The record does not exist",
      );
    }
  });

  it("leads only to a page of the app", async () => {
    const make = (link: string) =>
      push(anna, {
        op: "create",
        type: "view",
        entityId: randomUUID(),
        data: { title: "X", link },
      });
    for (const link of [
      "https://example.org",
      "//example.org",
      "/tasks/../api",
      "/api/session",
      "javascript:x",
    ]) {
      expect(await make(link), link).toContain("no page");
    }
    expect(await make("/companies?find=M%C3%BCller+%26+S%C3%B6hne")).toBe("applied");
    // A document with a star.
    expect(await make(`/documents/${randomUUID()}`)).toBe("applied");
    expect(await make("/documents/handbook")).toContain("no page");
  });
});
