import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { AgentConnection, AgentRequest } from "@unite/contracts";
import { displayName } from "@unite/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ActorsService } from "../src/actors/actors.service.js";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let provider: Server;
let webhookUrl: string;
let calls: { authorization: string | undefined; text: string }[] = [];
let answer: { status: number; headers?: Record<string, string>; delay?: number };
let anna: Member;
let ben: Member;
let screen: Device;
let claude: Client;
let agentToken: string;

const manage = (member: Pick<Member, "token">, method: string, path = "", body?: object) =>
  fetch(`${workspace.url}/api/agent${path}`, {
    method,
    headers: {
      authorization: `Bearer ${member.token}`,
      ...(body && { "content-type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });

/** With an access token. How a person lets Claude in is in `grants.test.ts`. */
async function connect(member: Member, webhookToken: string) {
  const response = await manage(member, "PUT", "", { webhookUrl, webhookToken });
  const { agentId } = (await response.json()) as AgentConnection;
  return workspace.app.get(ActorsService).renewToken(agentId);
}

async function openMcp(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport as Parameters<typeof client.connect>[0]);
  return client;
}

async function use<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const result = await claude.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(content?.text);
  return JSON.parse(content?.text ?? "null");
}

beforeAll(async () => {
  provider = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      calls.push({ authorization: request.headers.authorization, text: JSON.parse(body).text });
      response.writeHead(answer.status, answer.headers);
      const session = { claude_code_session_url: "https://claude.ai/code/session_1" };
      setTimeout(() => response.end(JSON.stringify(session)), answer.delay ?? 0);
    });
  });
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
  process.env.AGENT_WEBHOOK_ORIGINS = origin;
  webhookUrl = `${origin}/routines/1/fire`;

  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  screen = await Device.start(workspace.url, anna);
  agentToken = await connect(anna, "secret-1");
  claude = await openMcp(agentToken);
});

beforeEach(() => {
  calls = [];
  answer = { status: 200 };
});

afterAll(async () => {
  await claude.close();
  screen.crash();
  await workspace.stop();
  provider.close();
  delete process.env.AGENT_WEBHOOK_ORIGINS;
});

const slow = { timeout: 15_000, interval: 50 };
const requestOf = (id: string) => screen.client.get(id)?.request;
const reaches = (id: string, state: AgentRequest["state"]) =>
  vi.waitFor(() => expect(requestOf(id)?.state).toBe(state), slow);
/** Lets the time pass that a request waits for. */
async function hurry(id: string) {
  await workspace.sql.query("update agent_request set due_at = now() where entity_id = $1", [id]);
  workspace.app.get(SyncService).announce();
}

async function mention(body = "@claude please sort this out") {
  const targetId = await screen.client.create("task", { title: "Offer" });
  const id = await screen.client.create("comment", { targetId, body });
  await vi.waitFor(() => expect(screen.client.pendingCount).toBe(0), slow);
  return { id, targetId };
}

it("lets Claude work on a comment, in the name of whoever wrote it", async () => {
  const { id, targetId } = await mention();
  await reaches(id, "called");
  expect(calls).toHaveLength(1);
  expect(calls[0]?.authorization).toBe("Bearer secret-1");
  // What is said in the workspace stays there.
  expect(calls[0]?.text).not.toContain("sort this out");
  expect(requestOf(id)?.sessionUrl).toBe("https://claude.ai/code/session_1");

  const requests = await use<object[]>("get_requests");
  expect(requests).toMatchObject([{ requestId: id, targetId, by: "Anna" }]);
  await reaches(id, "working");
  expect(await use("get_requests")).toEqual([]);

  await use("update_task", { id: targetId, status: "next", assigneeId: anna.actor.id });
  await use("answer_request", { requestId: id, answer: "Sorted. @claude" });
  await reaches(id, "done");
  await expect(use("answer_request", { requestId: id, answer: "Again" })).rejects.toThrow(
    "already",
  );
  const comments = screen.client.list("comment").filter(({ data }) => data.targetId === targetId);
  expect(comments).toHaveLength(2);
  const agent = screen.client.actors.find(({ ownerId }) => ownerId === anna.actor.id);
  expect(screen.client.get(targetId)?.updatedBy).toBe(agent?.id);
  expect(agent && displayName(agent, screen.client.actors)).toBe("Anna's Claude");
  // Claude mentioning itself must not start another round.
  expect(calls).toHaveLength(1);
});

it("knows which paragraph a comment is about, and answers in the same place", async () => {
  const { id: documentId } = await use<{ id: string }>("create_document", {
    title: "Plan",
    markdown: "First thought\n\nSecond thought",
  });
  const { blocks } = await use<{ blocks: { id: string }[] }>("get", { id: documentId });
  const place = { blockId: blocks[1]?.id ?? "", quote: "Second thought" };
  await vi.waitFor(() => expect(screen.client.get(documentId)).toBeDefined(), slow);
  const before = await use<object[]>("history", { id: documentId });
  const id = await screen.client.create("comment", {
    targetId: documentId,
    body: "@claude shorter please",
    ...place,
  });
  await reaches(id, "called");
  expect(await use("get_requests")).toMatchObject([{ requestId: id, ...place }]);
  // In the thread, and that is about this place.
  expect(await use("answer_request", { requestId: id, answer: "Done" })).toMatchObject({
    data: { targetId: documentId, parentId: id, body: "Done" },
  });
  // Commenting is not writing: the text has no new entry in its history.
  expect(await use<object[]>("history", { id: documentId })).toEqual(before);
});

it("looks after the inbox of the person it works for", async () => {
  const other = await Device.start(workspace.url, ben);
  const targetId = await other.client.create("task", {
    title: "For you",
    assigneeId: anna.actor.id,
  });
  type Entry = { id: string; data: { aboutId: string } };
  const entries = async () =>
    (await use<Entry[]>("inbox")).filter(({ data }) => data.aboutId === targetId);
  await vi.waitFor(async () => expect(await entries()).toHaveLength(1), slow);
  await use("clear_from_inbox", { id: (await entries())[0]?.id });
  expect(await entries()).toEqual([]);
  // People hear about what their agent does, but not about what they do themselves.
  await use("create_comment", { targetId, body: "@Anna look" });
  expect(await entries()).toMatchObject([{ data: { reason: "mentioned" } }]);
  other.crash();
});

it("hears nothing more about what its person has left", async () => {
  const conversationId = await screen.client.create("conversation", {});
  await screen.client.create("participant", { conversationId, actorId: ben.actor.id });
  const messageId = await screen.client.create("message", { conversationId, body: "See file" });
  const targetId = await screen.client.addFile(new File(["x"], "x.txt"), messageId);
  const body = "@claude what is in here?";
  const id = await screen.client.create("comment", { targetId, body });
  await reaches(id, "called");
  const own = screen.client
    .list("participant")
    .find(({ data }) => data.conversationId === conversationId && data.actorId === anna.actor.id);
  await screen.client.delete("participant", own?.id ?? "");
  await vi.waitFor(() => expect(screen.client.get(id)).toBeUndefined(), slow);
  expect(await use("get_requests")).toEqual([]);
  await expect(use("answer_request", { requestId: id, answer: "Hm" })).rejects.toThrow();
});

it("only reacts to people who have connected an agent, and to real mentions", async () => {
  const phone = await Device.start(workspace.url, ben);
  const targetId = await phone.client.create("task", { title: "Ben's" });
  await phone.client.create("comment", { targetId, body: "@claude hello?" });
  for (const body of ["mail@claude.example", "claude", "@claudette"]) await mention(body);
  const { id } = await mention("Später, @Claude!");
  await reaches(id, "called");
  expect(calls).toHaveLength(1);
  phone.crash();
});

it("calls once for comments made offline, and not again when they are sent twice", async () => {
  screen.goOffline();
  const targetId = await screen.client.create("task", { title: "On a train" });
  const ids = [];
  for (const text of ["one", "two", "three"]) {
    ids.push(await screen.client.create("comment", { targetId, body: `@claude ${text}` }));
  }
  screen.goOnline();
  screen.loseNextResponse();
  await vi.waitFor(() => expect(screen.isOffline).toBe(true), slow);
  screen.goOnline();
  for (const id of ids) await reaches(id, "called");
  expect(calls).toHaveLength(1);
});

it("calls once for several comments, also if something else happens in between", async () => {
  screen.goOffline();
  const targetId = await screen.client.create("task", { title: "In a tunnel" });
  const ids = [];
  for (const text of ["one", "two", "three", "four", "five"]) {
    ids.push(await screen.client.create("comment", { targetId, body: `@claude ${text}` }));
  }
  const sync = workspace.app.get(SyncService);
  const others = setInterval(() => sync.announce(), 1);
  screen.goOnline();
  for (const id of ids) await reaches(id, "called");
  clearInterval(others);
  expect(calls).toHaveLength(1);
});

it("waits as long as the provider asks for", async () => {
  answer = { status: 429, headers: { "retry-after": "1200" } };
  const { id } = await mention();
  await vi.waitFor(() => expect(requestOf(id)?.problem).toContain("limit"), slow);
  expect(requestOf(id)?.state).toBe("waiting");
  const { rows } = await workspace.sql.query(
    "select extract(epoch from due_at - now())::int as wait, attempts from agent_request where entity_id = $1",
    [id],
  );
  expect(rows[0].wait).toBeGreaterThan(1100);
  expect(rows[0].attempts).toBe(0);
  answer = { status: 200 };
  await hurry(id);
  await reaches(id, "called");
  expect(calls).toHaveLength(2);
});

it("tries again during an outage, and says so when it gives up", async () => {
  answer = { status: 503 };
  const { id } = await mention();
  for (let attempt = 1; attempt <= 6; attempt++) {
    await vi.waitFor(() => expect(calls).toHaveLength(attempt), slow);
    if (attempt < 6) {
      await vi.waitFor(async () => {
        const { rows } = await workspace.sql.query(
          "select attempts from agent_request where entity_id = $1",
          [id],
        );
        expect(rows[0].attempts).toBe(attempt);
      }, slow);
      await hurry(id);
    }
  }
  await reaches(id, "failed");
  answer = { status: 200 };
  expect((await manage(anna, "POST", `/requests/${id}/retry`)).status).toBe(204);
  await reaches(id, "called");
});

it("explains wrong settings instead of trying again", async () => {
  answer = { status: 401 };
  const { id } = await mention();
  await reaches(id, "failed");
  expect(requestOf(id)?.problem).toContain("not valid");
  expect(calls).toHaveLength(1);
  const { connection } = (await (await manage(anna, "GET")).json()) as {
    connection: { problem: string };
  };
  expect(connection.problem).toContain("not valid");
  expect(await (await manage(anna, "POST", "/test")).json()).toMatchObject({ result: "refused" });
});

it("knows whether Claude has come after it was called", async () => {
  type Known = { connection: { lastCalledAt: string; answeredAt: string | null } };
  const known = async () => ((await (await manage(anna, "GET")).json()) as Known).connection;
  await manage(anna, "PUT", "", { webhookUrl, webhookToken: "secret-1" });
  // Coming by itself says nothing about whether it can be called.
  await use("get_requests");
  expect(await known()).toMatchObject({ lastCalledAt: null, answeredAt: null });
  expect(await (await manage(anna, "POST", "/test")).json()).toMatchObject({ result: "started" });
  expect(calls[0]?.text).toContain("get_requests");
  expect((await known()).answeredAt).toBeNull();
  await use("who_is_here");
  expect((await known()).answeredAt).toBeNull();
  await use("get_requests");
  const { lastCalledAt, answeredAt } = await known();
  expect(answeredAt && answeredAt >= lastCalledAt).toBe(true);
  // Another webhook has to show that it works, too.
  await manage(anna, "PUT", "", { webhookUrl, webhookToken: "secret-1" });
  expect(await known()).toMatchObject({ lastCalledAt: null, answeredAt: null });
});

it("does not wait for ever for an agent that disappears", async () => {
  const never = await mention();
  await reaches(never.id, "called");
  await hurry(never.id);
  await reaches(never.id, "failed");

  const midway = await mention();
  await reaches(midway.id, "called");
  await use("get_requests");
  await reaches(midway.id, "working");
  await hurry(midway.id);
  await reaches(midway.id, "failed");
  // Better late than never.
  await use("answer_request", { requestId: midway.id, answer: "Sorry, that took long" });
  await reaches(midway.id, "done");
});

it("keeps a request that Claude fetches while it is still being called", async () => {
  answer = { status: 200, delay: 800 };
  const { id } = await mention();
  await vi.waitFor(() => expect(calls).toHaveLength(1), slow);
  await use("get_requests");
  await reaches(id, "working");
  await new Promise((done) => setTimeout(done, 1_200));
  expect(requestOf(id)?.state).toBe("working");
  await use("answer_request", { requestId: id, answer: "Quick" });
});

it("lets nobody answer for another agent", async () => {
  const { id } = await mention();
  await reaches(id, "called");
  const other = await openMcp(await connect(ben, "secret-2"));
  const call = { name: "answer_request", arguments: { requestId: id, answer: "Mine" } };
  expect((await other.callTool(call)).isError).toBe(true);
  expect((await manage(ben, "POST", `/requests/${id}/retry`)).status).toBe(204);
  expect(requestOf(id)?.state).toBe("called");
  await other.close();
});

describe("a message", () => {
  const settle = () => vi.waitFor(() => expect(screen.client.pendingCount).toBe(0), slow);
  async function talk() {
    const conversationId = await screen.client.create("conversation", { name: "" });
    await screen.client.create("participant", { conversationId, actorId: ben.actor.id });
    const say = async (body: string, replyToId: string | null = null) => {
      const id = await screen.client.create("message", { conversationId, body, replyToId });
      await settle();
      return id;
    };
    return { conversationId, say };
  }

  it("calls Claude, which gets only that and what it answers, and replies there", async () => {
    const { conversationId, say } = await talk();
    await say("Something between us");
    const plan = await say("Print it, fold it, send it");
    const id = await say("@claude make tasks of this", plan);
    await reaches(id, "called");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.text).not.toContain("make tasks");
    const requests = await use<{ requestId: string }[]>("get_requests");
    // Others may still be there from before.
    expect(requests.filter(({ requestId }) => requestId === id)).toEqual([
      {
        requestId: id,
        type: "message",
        by: "Anna",
        at: expect.any(String),
        message: "@claude make tasks of this",
        conversationId,
        answersTo: { id: plan, by: "Anna", message: "Print it, fold it, send it" },
      },
    ]);
    await use("answer_request", { requestId: id, answer: "Three tasks. @claude" });
    await reaches(id, "done");
    const agent = screen.client.actors.find(
      ({ ownerId, disabled }) => ownerId === anna.actor.id && !disabled,
    );
    const isAnswer = ({ data }: { data: { replyToId: string | null } }) => data.replyToId === id;
    const theirs = await Device.start(workspace.url, ben);
    await vi.waitFor(() => {
      const [answer] = theirs.client.list("message").filter(isAnswer);
      expect(answer).toMatchObject({ createdBy: agent?.id, data: { conversationId } });
    }, slow);
    theirs.crash();
    expect(screen.client.list("comment").some(({ data }) => data.targetId === conversationId)).toBe(
      false,
    );
    expect(calls).toHaveLength(1);
  });

  it("says nothing of a deleted message, and is no call without a name", async () => {
    const { conversationId, say } = await talk();
    const gone = await say("Forget this");
    const id = await say("@claude what now?", gone);
    await screen.client.delete("message", gone);
    await settle();
    await reaches(id, "called");
    const [request] = await use<object[]>("get_requests");
    expect(request).toMatchObject({ requestId: id });
    expect(request).not.toHaveProperty("answersTo");
    await use("answer_request", { requestId: id, answer: "Nothing" });
    expect(requestOf(await say("claude is nice"))).toBeUndefined();
    // Whoever has no Claude of their own does not call that of somebody else.
    const theirs = await Device.start(workspace.url, ben);
    await vi.waitFor(() => expect(theirs.client.get(id)).toBeDefined(), slow);
    const asked = await theirs.client.create("message", { conversationId, body: "@claude hi" });
    await vi.waitFor(() => expect(screen.client.get(asked)).toBeDefined(), slow);
    const { rows } = await workspace.sql.query(
      "select agent_id from agent_request where entity_id = $1",
      [asked],
    );
    const annas = screen.client.actors.filter(({ ownerId }) => ownerId === anna.actor.id);
    expect(annas.map((agent) => agent.id)).not.toContain(rows[0]?.agent_id);
    theirs.crash();
  });
});

describe("a task", () => {
  const settle = () => vi.waitFor(() => expect(screen.client.pendingCount).toBe(0), slow);
  const own = () =>
    screen.client.actors.find(({ ownerId, disabled }) => ownerId === anna.actor.id && !disabled)
      ?.id as string;
  const rowOf = async (id: string) =>
    (await workspace.sql.query("select * from agent_request where entity_id = $1", [id])).rows[0];
  async function assign(data: object = {}) {
    const id = await screen.client.create("task", {
      title: "Write the offer",
      assigneeId: own(),
      ...data,
    });
    await settle();
    return id;
  }

  it("starts the agent it is assigned to, which answers on the task", async () => {
    const id = await assign();
    await reaches(id, "called");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.text).not.toContain("offer");
    const requests = await use<{ requestId: string }[]>("get_requests");
    expect(requests.filter(({ requestId }) => requestId === id)).toEqual([
      {
        requestId: id,
        type: "task",
        task: "Write the offer",
        targetId: id,
        by: "Anna",
        at: expect.any(String),
      },
    ]);
    await reaches(id, "working");
    // Finishing the task first must not end the request: the answer still follows.
    await use("update_task", { id, status: "done" });
    await use("answer_request", { requestId: id, answer: "It is in the project" });
    await reaches(id, "done");
    const [answered] = screen.client.list("comment").filter(({ data }) => data.targetId === id);
    expect(answered?.data).toMatchObject({ body: "It is in the project", parentId: null });
    expect(calls).toHaveLength(1);
  });

  it("starts it when it is assigned later, and only by that change", async () => {
    const id = await assign({ assigneeId: null });
    await screen.client.update("task", id, { title: "Another title" });
    await settle();
    expect(await rowOf(id)).toBeUndefined();
    await screen.client.update("task", id, { assigneeId: own() });
    await reaches(id, "called");
    await use("get_requests");
    await use("answer_request", { requestId: id, answer: "Done" });
    await reaches(id, "done");
    await screen.client.update("task", id, { title: "Third title", status: "next" });
    await settle();
    expect((await rowOf(id)).state).toBe("done");
    // Assigning it once more is asking once more.
    await screen.client.update("task", id, { status: "inbox", assigneeId: null });
    await settle();
    expect(await rowOf(id)).toBeUndefined();
    await screen.client.update("task", id, { assigneeId: own() });
    await reaches(id, "called");
    expect(calls).toHaveLength(2);
    await use("get_requests");
  });

  it("is taken back when somebody else gets it, or when it is finished before", async () => {
    answer = { status: 429, headers: { "retry-after": "1200" } };
    const moved = await assign();
    const finished = await assign();
    const begun = await assign();
    await workspace.sql.query("update agent_request set state = 'working' where entity_id = $1", [
      begun,
    ]);
    await screen.client.update("task", moved, { assigneeId: ben.actor.id });
    await screen.client.update("task", finished, { status: "done" });
    await screen.client.update("task", begun, { assigneeId: null });
    await settle();
    for (const id of [moved, finished, begun]) {
      expect(await rowOf(id)).toBeUndefined();
      await vi.waitFor(() => expect(requestOf(id)).toBeUndefined(), slow);
      await expect(use("answer_request", { requestId: id, answer: "Hm" })).rejects.toThrow("back");
    }
  });

  it("does not start anybody if it is done, old, or handed on by an agent", async () => {
    const done = await assign({ status: "done" });
    const old = randomUUID();
    await workspace.app.get(SyncService).push(anna.actor.id, [
      {
        id: randomUUID(),
        op: "create",
        type: "task",
        entityId: old,
        data: { title: "Imported", assigneeId: own() },
        dates: { createdAt: "2021-03-31T09:30:00.000Z" },
      } as { id: string },
    ]);
    const { id: byAgent } = await use<{ id: string }>("create_task", {
      title: "For myself",
      assigneeId: own(),
    });
    const toPerson = await assign({ assigneeId: ben.actor.id });
    for (const id of [done, old, byAgent, toPerson]) expect(await rowOf(id)).toBeUndefined();
  });

  it("cannot go to the Claude of somebody else, but to every person and plain agent", async () => {
    const push = async (by: string, change: object) => {
      const all = [{ id: randomUUID(), type: "task", ...change } as { id: string }];
      return (await workspace.app.get(SyncService).push(by, all))[0];
    };
    const refused = {
      status: "rejected",
      reason: expect.stringContaining("works for somebody else"),
    };
    const robot = await workspace.addMember("agent", "Robot");
    const data = { title: "From Ben", assigneeId: own() };
    for (const by of [ben, robot]) {
      const entityId = randomUUID();
      expect(await push(by.actor.id, { op: "create", entityId, data })).toMatchObject(refused);
      expect(screen.client.get(entityId)).toBeUndefined();
    }
    // Not with old dates either, which would only keep it from starting.
    const dates = { createdAt: "2021-03-31T09:30:00.000Z" };
    const imported = { op: "create", entityId: randomUUID(), data, dates };
    expect(await push(ben.actor.id, imported)).toMatchObject(refused);

    const id = await assign({ assigneeId: ben.actor.id });
    const change = { op: "update", entityId: id, data: { assigneeId: own() } };
    expect(await push(ben.actor.id, change)).toMatchObject(refused);
    // Her Claude may keep a task for itself. That does not start it.
    expect(await push(own(), change)).toMatchObject({ status: "applied" });
    expect(await rowOf(id)).toBeUndefined();
    // Ben can still work on a task that her Claude has, and take it away.
    for (const data of [{ title: "Better" }, { status: "next" }, { assigneeId: robot.actor.id }]) {
      const result = await push(ben.actor.id, { op: "update", entityId: id, data });
      expect(result).toMatchObject({ status: "applied" });
    }
    // An agent without a webhook cannot be started. It finds its tasks by itself.
    expect(await rowOf(id)).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it("stays with whom it is when somebody else restores a version that a Claude had", async () => {
    const id = await assign();
    await reaches(id, "called");
    await screen.client.update("task", id, { title: "Changed", assigneeId: ben.actor.id });
    await settle();
    const [first] = (
      await workspace.sql.query(
        "select version from entity_version where entity_id = $1 and data->>'assigneeId' = $2",
        [id, own()],
      )
    ).rows;
    const restore = (by: string, version: number) =>
      workspace.app.get(SyncService).push(by, [
        { id: randomUUID(), op: "restore", type: "task", entityId: id, version } as {
          id: string;
        },
      ]);
    expect(first).toBeDefined();
    expect(await restore(ben.actor.id, first.version)).toMatchObject([{ status: "applied" }]);
    await vi.waitFor(
      () =>
        expect(screen.client.get(id)?.data).toMatchObject({
          title: "Write the offer",
          assigneeId: ben.actor.id,
        }),
      slow,
    );
    expect(calls).toHaveLength(1);
  });

  it("can be tried again only by the person the agent works for", async () => {
    answer = { status: 401 };
    const id = await assign();
    await reaches(id, "failed");
    answer = { status: 200 };
    expect((await manage(ben, "POST", `/requests/${id}/retry`)).status).toBe(204);
    expect((await rowOf(id)).state).toBe("failed");
    expect((await manage(anna, "POST", `/requests/${id}/retry`)).status).toBe(204);
    await reaches(id, "called");
  });

  it("that is deleted is not handed out", async () => {
    const id = await assign();
    await reaches(id, "called");
    await screen.client.delete("task", id);
    await settle();
    expect(await use("get_requests")).not.toContainEqual(
      expect.objectContaining({ requestId: id }),
    );
  });
});

it("never gives out the token of the webhook, and calls no other addresses", async () => {
  const text = await (await manage(anna, "GET")).text();
  expect(text).toContain(webhookUrl);
  expect(text).not.toContain("secret-1");
  for (const url of ["http://127.0.0.1:1/x", "https://example.org/", "file:///etc/passwd", "x"]) {
    expect((await manage(anna, "PUT", "", { webhookUrl: url, webhookToken: "t" })).status).toBe(
      400,
    );
  }
  // Agents do not manage agents.
  expect((await manage({ token: agentToken }, "GET")).status).toBe(403);
});

it("stops everything when it is disconnected, and comes back as the same agent", async () => {
  const { id } = await mention();
  await reaches(id, "called");
  expect((await manage(anna, "DELETE")).status).toBe(204);
  await reaches(id, "failed");
  await expect(openMcp(agentToken)).rejects.toThrow();
  const again = await mention();
  expect(requestOf(again.id)).toBeUndefined();

  const before = screen.client.actors.find(({ ownerId }) => ownerId === anna.actor.id);
  const response = await manage(anna, "PUT", "", { webhookUrl, webhookToken: "secret-3" });
  expect(await response.json()).toMatchObject({ agentId: before?.id, hasToken: false });
  // A webhook does not bring back an access that was ended.
  await expect(openMcp(agentToken)).rejects.toThrow();
});

it("works through MCP without a webhook, and says that nothing can wake it", async () => {
  const dora = await workspace.addMember("human", "Dora");
  const device = await Device.start(workspace.url, dora);
  const connectionOf = async () => (await (await manage(dora, "GET")).json()).connection;
  const token = await connect(dora, "secret-5");
  expect((await manage(dora, "DELETE", "/webhook")).status).toBe(204);
  await (await openMcp(token)).close();
  expect(await connectionOf()).toMatchObject({ webhookUrl: null, problem: null, hasToken: true });

  const targetId = await device.client.create("task", { title: "Offer" });
  const id = await device.client.create("comment", { targetId, body: "@claude help" });
  const request = () => device.client.get(id)?.request;
  await vi.waitFor(() => expect(request()?.state).toBe("failed"), slow);
  expect(request()?.problem).toContain("webhook");
  expect(await (await manage(dora, "POST", "/test")).json()).toMatchObject({ result: "refused" });
  expect((await manage(dora, "PUT", "", { webhookUrl })).status).toBe(400);

  // A webhook added later leaves the access as it is, and what was asked before can be asked again.
  await manage(dora, "PUT", "", { webhookUrl, webhookToken: "secret-5" });
  await (await openMcp(token)).close();
  await manage(dora, "POST", `/requests/${id}/retry`);
  await vi.waitFor(() => expect(request()?.state).toBe("called"), slow);

  expect((await manage(dora, "DELETE", "/token")).status).toBe(204);
  await expect(openMcp(token)).rejects.toThrow();
  expect(await connectionOf()).toMatchObject({ webhookUrl, hasToken: false });
  // Nothing is left that Claude could come in with, or be woken by.
  expect((await manage(dora, "DELETE", "/webhook")).status).toBe(204);
  expect(await connectionOf()).toBeNull();
  device.crash();
});

it("goes when its owner goes", async () => {
  const carla = await workspace.addMember("human", "Carla");
  const token = await connect(carla, "secret-4");
  await workspace.sql.query("update actor set disabled_at = now() where id = $1", [carla.actor.id]);
  await expect(openMcp(token)).rejects.toThrow();
});
