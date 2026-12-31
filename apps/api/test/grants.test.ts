import { createHash, randomBytes } from "node:crypto";
import {
  type OAuthClientProvider,
  UnauthorizedError,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { AgentConnection } from "@unite/contracts";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AccountsService } from "../src/accounts/accounts.service.js";
import { type Browser, cli, join, query, workspace } from "./accounts.js";

const HERE = "https://unite.example.org";
const MCP = `${HERE}/api/mcp`;
const CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const WEB = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const CHATGPT = "https://chatgpt.com/oauth/client.json";
const CHATGPT_RETURN = "https://chatgpt.com/connector_platform_oauth_redirect";
const WEB_RETURN = "https://claude.ai/api/mcp/auth_callback";

/** What Claude publishes about itself, as of December 2026. */
const documents: Record<string, object> = {
  [CODE]: {
    client_id: CODE,
    client_name: "Claude Code",
    redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
  },
  [WEB]: { client_id: WEB, client_name: "Claude", redirect_uris: [WEB_RETURN] },
  [CHATGPT]: { client_id: CHATGPT, client_name: "ChatGPT", redirect_uris: [CHATGPT_RETURN] },
  "https://claude.ai/oauth/pretends": {
    client_id: WEB,
    client_name: "Claude",
    redirect_uris: ["https://evil.example/"],
  },
};
let fetched: string[] = [];

beforeAll(() => {
  const before = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    // There is no proxy in front of the server here.
    if (url.startsWith(`${HERE}/`)) return before(url.replace(HERE, workspace.url), init);
    if (!url.startsWith("http://127.0.0.1")) fetched.push(url);
    const document = documents[url];
    return document ? Promise.resolve(Response.json(document)) : before(input, init);
  });
});

/** Claude as it is, with the sign-in of the official library. */
class Claude implements OAuthClientProvider {
  saved: OAuthTokens | undefined;
  asked: URL | undefined;
  private verifier = "";
  constructor(
    readonly clientMetadataUrl: string,
    readonly redirectUrl: string,
  ) {}
  clientMetadata = { redirect_uris: [] };
  private info: { client_id: string } | undefined;
  clientInformation = () => this.info;
  saveClientInformation = (info: { client_id: string }) => {
    this.info = info;
  };
  tokens = () => this.saved;
  saveTokens = (tokens: OAuthTokens) => {
    this.saved = tokens;
  };
  redirectToAuthorization = (url: URL) => {
    this.asked = url;
  };
  saveCodeVerifier = (verifier: string) => {
    this.verifier = verifier;
  };
  codeVerifier = () => this.verifier;
  state = () => "state of claude";

  open() {
    const client = new Client({ name: "test", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(MCP), { authProvider: this });
    const connecting = client.connect(transport as Parameters<typeof client.connect>[0]);
    return { client, transport, connecting };
  }

  /** From the first request to being in. */
  async signIn(browser: Browser) {
    const { transport, connecting } = this.open();
    await expect(connecting).rejects.toThrow(UnauthorizedError);
    const back = await agree(browser, this.asked as URL);
    expect(back.searchParams.get("state")).toBe("state of claude");
    expect(back.searchParams.get("iss")).toBe(HERE);
    await transport.finishAuth(back.searchParams.get("code") ?? "");
  }

  async whoAmI() {
    const { client, connecting } = this.open();
    await connecting;
    const result = await client.callTool({ name: "create_task", arguments: { title: "Hello" } });
    await client.close();
    const [content] = result.content as { text: string }[];
    const { id } = JSON.parse(content?.text ?? "null");
    const { rows } = await query(
      "select a.id, a.owner_id from entity e join actor a on a.id = e.created_by where e.id = $1",
      [id],
    );
    return rows[0] as { id: string; owner_id: string };
  }
}

/** The page of the app that Claude sends the browser to. */
async function questionOf(browser: Browser, url: URL) {
  const page = await browser.follow(`${url.pathname.replace("/api/", "")}${url.search}`);
  expect(page).toMatch(/^https:\/\/unite\.example\.org\/connect-agent\?/);
  return page.slice(page.indexOf("?") + 1);
}
async function agree(browser: Browser, url: URL, allow = true) {
  const question = await questionOf(browser, url);
  const { status, body } = await browser.call("POST", "oauth/answer", { query: question, allow });
  expect(status).toBe(200);
  return new URL(body.url);
}

const verifier = randomBytes(32).toString("base64url");
const ask = (changes: Record<string, string | undefined> = {}) => {
  const all = {
    response_type: "code",
    client_id: WEB,
    redirect_uri: WEB_RETURN,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    resource: MCP,
    ...changes,
  };
  const given = Object.entries(all).filter((entry): entry is [string, string] => !!entry[1]);
  return new URLSearchParams(given).toString();
};
const codeFor = async (browser: Browser) => {
  const { body } = await browser.call("POST", "oauth/answer", { query: ask(), allow: true });
  return new URL(body.url).searchParams.get("code") ?? "";
};
async function post(path: "token" | "revoke", input: Record<string, string>) {
  const response = await fetch(`${workspace.url}/api/oauth/${path}`, {
    method: "POST",
    body: new URLSearchParams(input),
  });
  return { status: response.status, body: await response.json() };
}
const exchange = (code: string, changes: Record<string, string> = {}) =>
  post("token", {
    grant_type: "authorization_code",
    client_id: WEB,
    redirect_uri: WEB_RETURN,
    code,
    code_verifier: verifier,
    ...changes,
  });
const refresh = (token: string, client = WEB) =>
  post("token", { grant_type: "refresh_token", client_id: client, refresh_token: token });
const mcp = (token?: string) =>
  fetch(`${workspace.url}/api/mcp`, {
    method: "POST",
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
const connectionOf = async (browser: Browser) =>
  (await browser.call("GET", "agent")).body.connection as AgentConnection | null;

it("lets ChatGPT in, as an agent with that name", async () => {
  const { id, browser } = await join();
  const chatgpt = new Claude(CHATGPT, CHATGPT_RETURN);
  await chatgpt.signIn(browser);
  expect((await chatgpt.whoAmI()).owner_id).toBe(id);
  expect(await connectionOf(browser)).toMatchObject({
    provider: "chatgpt",
    name: "ChatGPT",
    grants: [{ name: "ChatGPT" }],
  });
});

it("lets the library of the standard in, as the Claude of whoever agreed", async () => {
  const anna = await join();
  const ben = await join();
  expect(await connectionOf(anna.browser)).toBeNull();
  const code = new Claude(CODE, "http://localhost:51234/callback");
  await code.signIn(anna.browser);
  // Allowed, but it has not done anything yet.
  expect((await connectionOf(anna.browser))?.grants).toMatchObject([
    { name: "Claude Code", lastUsedAt: null },
  ]);
  const agent = await code.whoAmI();
  expect(agent.owner_id).toBe(anna.id);

  // Two colleagues with the same connector each have a Claude of their own.
  const web = new Claude(WEB, WEB_RETURN);
  await web.signIn(ben.browser);
  expect((await web.whoAmI()).owner_id).toBe(ben.id);

  // Another place of the same person is the same Claude.
  const second = new Claude(WEB, WEB_RETURN);
  await second.signIn(anna.browser);
  expect((await second.whoAmI()).id).toBe(agent.id);
  const grants = (await connectionOf(anna.browser))?.grants ?? [];
  expect(grants.map(({ name }) => name)).toEqual(["Claude Code", "Claude"]);
  expect(grants[0]?.lastUsedAt).not.toBeNull();

  // One goes, the other stays. Nobody can end that of somebody else.
  const path = `agent/grants/${grants[0]?.id}`;
  await ben.browser.call("DELETE", path);
  expect((await connectionOf(anna.browser))?.grants).toHaveLength(2);
  expect((await anna.browser.call("DELETE", path)).status).toBe(204);
  expect((await mcp(code.saved?.access_token)).status).toBe(401);
  expect((await mcp(second.saved?.access_token)).status).toBe(200);
});

it("renews the access by itself when it is over", async () => {
  const { browser } = await join();
  const claude = new Claude(WEB, WEB_RETURN);
  await claude.signIn(browser);
  const before = claude.saved;
  await query("update agent_token set expires_at = now() where kind = 'access'");
  await claude.whoAmI();
  expect(claude.saved?.access_token).not.toBe(before?.access_token);
  expect(claude.saved?.refresh_token).not.toBe(before?.refresh_token);
});

describe("nobody else gets in", () => {
  it("shows strangers the way to the door, and nothing more", async () => {
    const response = await mcp();
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${HERE}/.well-known/oauth-protected-resource/api/mcp"`,
    );
    expect((await mcp("uniteg_made-up")).status).toBe(401);
    for (const path of ["question", "answer"]) {
      const answer = await fetch(`${workspace.url}/api/oauth/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: ask(), ...(path === "answer" && { allow: true }) }),
      });
      expect(answer.status).toBe(401);
    }
  });

  it("takes an answer only from the app itself, and only from a person", async () => {
    const { browser, id } = await join();
    const body = { query: ask(), allow: true };
    const elsewhere = { "sec-fetch-site": "cross-site" };
    expect((await browser.call("POST", "oauth/answer", body, elsewhere)).status).toBe(403);
    const { body: tokens } = await exchange(await codeFor(browser));
    const agent = await fetch(`${workspace.url}/api/oauth/answer`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${tokens.access_token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    expect(agent.status).toBe(401);
    expect(id).toBeDefined();
  });

  it("knows only Claude and ChatGPT, and sends nobody to an address that is not its own", async () => {
    const { browser } = await join();
    fetched = [];
    for (const change of [
      { client_id: "https://evil.example/client" },
      { client_id: "https://claude.ai.evil.example/client" },
      { client_id: "http://claude.ai/oauth/mcp-oauth-client-metadata" },
      { client_id: "http://127.0.0.1:1/client" },
      { client_id: "https://claude.ai/oauth/pretends" },
      { redirect_uri: "https://evil.example/" },
      { redirect_uri: `${WEB_RETURN}/more` },
      { redirect_uri: "http://localhost:1/callback" },
      { client_id: CODE, redirect_uri: "http://evil.example/callback" },
      { client_id: CODE, redirect_uri: "http://localhost:1/other" },
      { client_id: CODE, redirect_uri: "http://localhost@evil.example/callback" },
      { client_id: CODE, redirect_uri: "javascript:alert(1)" },
      { code_challenge: undefined },
      { code_challenge_method: "plain" },
      { response_type: "token" },
      { resource: "https://other.example/api/mcp" },
    ]) {
      const body = { query: ask(change), allow: true };
      const { status } = await browser.call("POST", "oauth/answer", body);
      expect(status, JSON.stringify(change)).toBe(400);
    }
    // The server never looks at an address that somebody else has chosen.
    expect(new Set(fetched.map((url) => new URL(url).origin))).toEqual(
      new Set(["https://claude.ai"]),
    );
    const port = { client_id: CODE, redirect_uri: "http://127.0.0.1:4321/callback" };
    const { body } = await browser.call("POST", "oauth/question", { query: ask(port) });
    expect(body).toEqual({ name: "Claude Code", host: null });
    const { body: web } = await browser.call("POST", "oauth/question", { query: ask() });
    expect(web).toEqual({ name: "Claude", host: "claude.ai" });
  });

  it("gives nothing to whoever is refused", async () => {
    const { browser } = await join();
    const query = ask({ state: "1" });
    const { body } = await browser.call("POST", "oauth/answer", { query, allow: false });
    const url = new URL(body.url);
    expect(url.searchParams.get("error")).toBe("access_denied");
    expect(url.searchParams.get("code")).toBeNull();
    expect(await connectionOf(browser)).toBeNull();
  });

  it("takes a code once, soon, and only from the one who asked", async () => {
    const { browser } = await join();
    const wrong = { status: 400, body: { error: "invalid_grant" } };
    const used = await codeFor(browser);
    expect((await exchange(used)).status).toBe(200);
    expect(await exchange(used)).toMatchObject(wrong);
    for (const change of [
      { code_verifier: "x".repeat(43) },
      { client_id: CODE },
      { redirect_uri: "https://claude.ai/other" },
    ]) {
      const code = await codeFor(browser);
      expect(await exchange(code, change)).toMatchObject(wrong);
      // Whoever tried has used it up.
      expect(await exchange(code)).toMatchObject(wrong);
    }
    const late = await codeFor(browser);
    await query("update agent_code set expires_at = now()");
    expect(await exchange(late)).toMatchObject(wrong);
    const other = await exchange(await codeFor(browser), { resource: "https://other.example/" });
    expect(other).toMatchObject({ status: 400, body: { error: "invalid_target" } });
    expect(await post("token", { grant_type: "password" })).toMatchObject({
      body: { error: "unsupported_grant_type" },
    });
  });

  it("lets a refresh token work once, and ends everything if it was copied", async () => {
    const { browser } = await join();
    const { body: first } = await exchange(await codeFor(browser));
    expect((await refresh(first.refresh_token, CODE)).status).toBe(400);
    expect((await refresh(first.access_token)).status).toBe(400);
    expect((await mcp(first.refresh_token)).status).toBe(401);
    const { body: second } = await refresh(first.refresh_token);
    // The answer got lost on the way.
    expect((await refresh(first.refresh_token)).status).toBe(200);
    expect((await mcp(second.access_token)).status).toBe(200);
    await query(
      "update agent_token set used_at = now() - interval '2 minutes' where used_at is not null",
    );
    expect((await refresh(first.refresh_token)).status).toBe(400);
    expect((await refresh(second.refresh_token)).status).toBe(400);
    expect((await mcp(second.access_token)).status).toBe(401);
  });

  it("lets what Claude has open nothing but MCP", async () => {
    const { browser } = await join();
    const { body } = await exchange(await codeFor(browser));
    for (const path of ["session", "agent", "sync/pull?cursor=0", "account"]) {
      const response = await fetch(`${workspace.url}/api/${path}`, {
        headers: { authorization: `Bearer ${body.access_token}` },
      });
      expect(response.status, path).toBe(401);
    }
  });

  it("ends with the access of the person, and does not come back with it", async () => {
    const { browser, id } = await join();
    const { body } = await exchange(await codeFor(browser));
    const waiting = await codeFor(browser);
    expect((await mcp(body.access_token)).status).toBe(200);
    await workspace.app.get(AccountsService).disable(id);
    expect((await mcp(body.access_token)).status).toBe(401);
    expect((await refresh(body.refresh_token)).status).toBe(400);
    expect((await exchange(waiting)).status).toBe(400);
    expect((await cli("enable", id)).failed).toBe(false);
    expect((await mcp(body.access_token)).status).toBe(401);
  });
});

it("ends when Claude gives it back, or when it has not come for months", async () => {
  const { browser, id } = await join();
  const { body } = await exchange(await codeFor(browser));
  expect((await post("revoke", { token: body.refresh_token })).status).toBe(200);
  expect((await mcp(body.access_token)).status).toBe(401);
  // Nobody can give it tasks any more.
  expect(await connectionOf(browser)).toBeNull();
  const { rows } = await query("select disabled_at from actor where owner_id = $1", [id]);
  expect(rows[0].disabled_at).not.toBeNull();

  await exchange(await codeFor(browser));
  expect((await connectionOf(browser))?.grants).toHaveLength(1);
  await query("update agent_token set expires_at = now()");
  expect((await connectionOf(browser))?.grants).toEqual([]);
  await exchange(await codeFor(browser));
  expect((await query("select * from agent_grant")).rows).toHaveLength(1);
});
