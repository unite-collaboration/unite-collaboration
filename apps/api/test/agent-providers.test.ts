import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type AgentConnection, type ConnectAgent, callsAgent } from "@unite/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { letInForCall } from "../src/agents/tokens.js";
import type { Database } from "../src/database/database.js";
import { DATABASE } from "../src/database/database.module.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

interface Sent {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown> & { tools?: Record<string, unknown>[] };
}

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
/** What has reached one of the providers, none of which is really asked here. */
let sent: Sent[] = [];
let answers: Record<string, () => Response> = {};
const hosts = ["api.chatgpt.com", "generativelanguage.googleapis.com", "api.mistral.ai"];
const slow = { timeout: 15_000, interval: 50 };
const TRIGGER = "https://api.chatgpt.com/v1/workspace_agents/agtch_1/trigger";

const manage = async (member: Member, method: string, path = "", body?: object) => {
  const response = await fetch(`${workspace.url}/api/agent${path}`, {
    method,
    headers: {
      authorization: `Bearer ${member.token}`,
      ...(body && { "content-type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
};
const connect = (member: Member, input: ConnectAgent) => manage(member, "PUT", "", input);
const connectionOf = async (member: Member): Promise<AgentConnection> =>
  (await manage(member, "GET")).body.connection;

async function comeIn(authorization = "") {
  const client = new Client({ name: "test", version: "1.0.0" });
  const url = new URL(`${workspace.url}/api/mcp`);
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { authorization } },
  });
  await client.connect(transport as Parameters<typeof client.connect>[0]);
  return client;
}
const use = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  return JSON.parse((result.content as { text: string }[])[0]?.text ?? "null");
};

async function newcomer(name: string) {
  const member = await workspace.addMember("human", name);
  const device = await Device.start(workspace.url, member);
  const targetId = await device.client.create("task", { title: "Offer" });
  const write = (body: string) => device.client.create("comment", { targetId, body });
  const requestOf = (id: string) => device.client.get(id)?.request;
  const reaches = (id: string, state: string) =>
    vi.waitFor(() => expect(requestOf(id)?.state).toBe(state), slow);
  return { member, device, write, requestOf, reaches };
}

beforeAll(async () => {
  delete process.env.AGENT_WEBHOOK_ORIGINS;
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!hosts.includes(new URL(url).hostname)) return real(input, init);
    const { method = "GET", headers, body } = init ?? {};
    sent.push({
      method,
      url,
      headers: headers as Record<string, string>,
      body: body ? JSON.parse(String(body)) : {},
    });
    const answer = answers[`${method} ${new URL(url).pathname}`];
    return answer?.() ?? new Response("{}", { status: 404 });
  });
  workspace = await startWorkspace();
});
beforeEach(() => {
  sent = [];
  answers = {};
});
afterAll(async () => {
  await workspace.stop();
  vi.unstubAllGlobals();
});

describe("waking", () => {
  it("starts an agent of ChatGPT by its trigger", async () => {
    const { member, device, write, requestOf, reaches } = await newcomer("Mira");
    answers["POST /v1/workspace_agents/agtch_1/trigger"] = () =>
      Response.json({ conversation_url: "https://chatgpt.com/c/1" }, { status: 202 });
    const input = { provider: "chatgpt", webhookToken: "secret" } as const;
    for (const webhookUrl of [
      undefined,
      "https://api.chatgpt.com/v1/me",
      "https://evil.example/",
    ]) {
      const { status } = await connect(member, { ...input, ...(webhookUrl && { webhookUrl }) });
      expect(status).toBe(400);
    }
    const { body } = await connect(member, { ...input, webhookUrl: TRIGGER });
    expect(body).toMatchObject({ provider: "chatgpt", name: "ChatGPT", webhookUrl: TRIGGER });
    expect(JSON.stringify(body)).not.toContain("secret");

    const id = await write("@chatgpt please sort this out");
    await reaches(id, "called");
    expect(requestOf(id)?.sessionUrl).toBe("https://chatgpt.com/c/1");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ url: TRIGGER, headers: { authorization: "Bearer secret" } });
    // It comes with the access its person has given it, and is told nothing but that there is something.
    expect(Object.keys(sent[0]?.body ?? {})).toEqual(["input"]);
    expect(JSON.stringify(sent)).not.toMatch(/sort this out|uniteg_/);
    device.crash();
  });

  it("gives Gemini access for the call, and ends it with the connection", async () => {
    const { member, device, write, reaches } = await newcomer("Noah");
    answers["POST /v1beta/interactions"] = () =>
      Response.json({ id: "interaction-1", status: "in_progress" });
    const { body } = await connect(member, { provider: "gemini", webhookToken: "key" });
    expect(body).toMatchObject({ provider: "gemini", name: "Gemini", grants: [] });
    const id = await write("@Gemini please sort this out");
    await reaches(id, "called");
    const [call] = sent;
    expect(call?.headers).toMatchObject({ "x-goog-api-key": "key" });
    expect(call?.body).toMatchObject({ background: true, environment: "remote" });
    expect(JSON.stringify(call)).not.toContain("sort this out");
    const [tool] = call?.body.tools ?? [];
    expect(tool).toMatchObject({ type: "mcp_server", name: "unite" });
    expect(tool?.url).toMatch(/\/api\/mcp$/);

    const { Authorization } = (tool?.headers ?? {}) as Record<string, string>;
    const gemini = await comeIn(Authorization);
    const [request] = await use(gemini, "get_requests");
    expect(request).toMatchObject({ requestId: id, comment: "@Gemini please sort this out" });
    await use(gemini, "answer_request", { requestId: id, answer: "Done" });
    await reaches(id, "done");
    // Only MCP, as for everybody else.
    const headers = { authorization: Authorization ?? "" };
    expect((await fetch(`${workspace.url}/api/account`, { headers })).status).toBe(401);

    // Another key ends what the old one has opened.
    await connect(member, { provider: "gemini", webhookToken: "another key" });
    await expect(comeIn(Authorization)).rejects.toThrow();
    await write("@gemini once more");
    await vi.waitFor(() => expect(sent).toHaveLength(2), slow);
    const [next] = sent[1]?.body.tools ?? [];
    const { Authorization: later } = (next?.headers ?? {}) as Record<string, string>;
    await (await comeIn(later)).close();
    expect((await manage(member, "DELETE", "/webhook")).status).toBe(204);
    await expect(comeIn(later)).rejects.toThrow();
    device.crash();
  });

  it("makes a connector for Mistral, and removes it once it is finished", async () => {
    const { member, device, write, reaches } = await newcomer("Olga");
    let finish = () => {};
    answers["POST /v1/connectors"] = () => Response.json({ id: "connector-1" });
    answers["DELETE /v1/connectors/connector-1"] = () => Response.json({});
    answers["POST /v1/conversations"] = () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("event: conversation.response.started\n"));
            finish = () => controller.close();
          },
        }),
      );
    await connect(member, { provider: "mistral", webhookToken: "key" });
    const id = await write("@mistral please sort this out");
    await reaches(id, "called");
    const [connector, conversation] = sent;
    expect(connector?.body).toMatchObject({ visibility: "private" });
    expect(connector?.body.name).toMatch(/^[\w-]{1,64}$/);
    expect(conversation?.body).toMatchObject({
      stream: true,
      tools: [{ type: "connector", connector_id: "connector-1" }],
    });
    const { Authorization } = (connector?.body.headers ?? {}) as Record<string, string>;
    const mistral = await comeIn(Authorization);
    expect(await use(mistral, "get_requests")).toHaveLength(1);
    // As long as it works, it needs it.
    expect(sent.some(({ method }) => method === "DELETE")).toBe(false);
    finish();
    await vi.waitFor(() => expect(sent.at(-1)?.method).toBe("DELETE"), slow);
    device.crash();
  });

  it("says what is wrong with a key, and leaves nothing behind", async () => {
    const { member, device, write, requestOf, reaches } = await newcomer("Paul");
    answers["POST /v1/connectors"] = () => Response.json({ id: "connector-2" });
    answers["DELETE /v1/connectors/connector-2"] = () => Response.json({});
    answers["POST /v1/conversations"] = () => new Response("{}", { status: 401 });
    await connect(member, { provider: "mistral", webhookToken: "wrong" });
    const id = await write("@mistral hello");
    await reaches(id, "failed");
    expect(requestOf(id)?.problem).toBe("The API key is not valid");
    await vi.waitFor(() => expect(sent.at(-1)?.method).toBe("DELETE"), slow);
    // A key is only for the one it came from.
    expect((await connect(member, { provider: "gemini" })).status).toBe(400);
    expect((await connect(member, { provider: "mistral" })).status).toBe(200);
    device.crash();
  });
});

it("gives no access to a call that is overtaken by the end of the connection", async () => {
  const { member, device } = await newcomer("Vera");
  await connect(member, { provider: "gemini", webhookToken: "key" });
  const { agentId } = await connectionOf(member);
  const db = workspace.app.get<Database>(DATABASE);
  const { rows } = await workspace.sql.query(
    "select webhook_token from agent_connection where agent_id = $1",
    [agentId],
  );
  const used = rows[0].webhook_token;
  await letInForCall(db, agentId, "gemini", used);
  await connect(member, { provider: "gemini", webhookToken: "another key" });
  await expect(letInForCall(db, agentId, "gemini", used)).rejects.toThrow("has changed");
  await manage(member, "DELETE", "/webhook");
  await expect(letInForCall(db, agentId, "gemini", used)).rejects.toThrow("has changed");
  device.crash();
});

describe("the name", () => {
  it("is up to its person, and only that calls it", async () => {
    const { member, device, write, requestOf, reaches } = await newcomer("Rosa");
    answers["POST /v1beta/interactions"] = () => Response.json({ id: "1" });
    await connect(member, { provider: "gemini", webhookToken: "key" });
    expect((await manage(member, "PUT", "/name", { name: "Klaus" })).status).toBe(204);
    expect((await connectionOf(member)).name).toBe("Klaus");
    const other = await write("@gemini and @claude, are you there?");
    const id = await write("What do you think, @klaus?");
    await reaches(id, "called");
    expect(requestOf(other)).toBeUndefined();
    // It stays, whoever wakes it.
    await connect(member, { provider: "chatgpt", webhookUrl: TRIGGER, webhookToken: "secret" });
    expect(await connectionOf(member)).toMatchObject({ name: "Klaus", provider: "chatgpt" });
    device.crash();
  });

  it("is one word that nobody else has", async () => {
    const { member, device } = await newcomer("Tom");
    await workspace.addMember("human", "Klara Huber");
    await connect(member, { provider: "gemini", webhookToken: "key" });
    for (const name of ["", "two words", "@klaus", "a.b", "x".repeat(31)]) {
      expect((await manage(member, "PUT", "/name", { name })).status).toBe(400);
    }
    expect((await manage(member, "PUT", "/name", { name: "klara" })).status).toBe(409);
    expect((await manage(member, "PUT", "/name", { name: "Jörg-2" })).status).toBe(204);
    device.crash();
  });

  it("is not that of somebody whose name only begins with it", () => {
    const huber = { actorId: "1", name: "Klaus Huber" };
    expect(callsAgent("@Klaus Huber, please", "Klaus", [huber])).toBe(false);
    expect(callsAgent("@Klaus Huber and @klaus", "Klaus", [huber])).toBe(true);
    expect(callsAgent("@klausi", "Klaus")).toBe(false);
    expect(callsAgent("me@klaus.example", "Klaus")).toBe(false);
    expect(callsAgent("@Jörg!", "Jörg")).toBe(true);
    expect(callsAgent("@jörgen", "Jörg")).toBe(false);
    expect(callsAgent("Später, @Claude!")).toBe(true);
  });
});
