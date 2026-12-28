import { mkdtemp, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { eventually, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;

beforeAll(async () => {
  const root = await mkdtemp(join(tmpdir(), "unite-web-"));
  await writeFile(join(root, "index.html"), "<title>unite</title>");
  process.env.WEB_ROOT = root;
  workspace = await startWorkspace();
  delete process.env.WEB_ROOT;
  anna = await workspace.addMember("human", "Anna");
});

afterAll(() => workspace.stop());

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  fetch(`${workspace.url}/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
const signedIn = () => ({ authorization: `Bearer ${anna.token}` });

describe("a request", () => {
  it("is not read as a whole if a stranger sends it", async () => {
    // It would be refused as damaged if somebody had read it.
    const damaged = "x".repeat(100_000);
    expect((await post("sync/push", damaged)).status).toBe(401);
    expect((await post("sync/push", damaged, { authorization: "Bearer wrong" })).status).toBe(401);
    expect(await (await post("oauth/token", damaged)).json()).toEqual({ error: "invalid_request" });
    const called = await post("mcp", damaged, { authorization: "Bearer uniteg_old" });
    expect(called.status).toBe(401);
    expect(called.headers.get("www-authenticate")).toContain("resource_metadata");

    expect((await post("sync/push", damaged, signedIn())).status).toBe(400);
    const large = JSON.stringify({ mutations: [], padding: damaged });
    expect((await post("sync/push", large, signedIn())).status).toBe(200);
  });

  it("is read only as far as strangers may go if it does not say how long it is", async () => {
    const send = (path: string, parts: string[]) =>
      new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
        const headers = { "content-type": "application/json", "transfer-encoding": "chunked" };
        const sent = request(`${workspace.url}/api/${path}`, { method: "POST", headers });
        sent.on("response", async (response) => {
          let body = "";
          for await (const part of response) body += part;
          resolve({ status: response.statusCode, body });
        });
        sent.on("error", reject);
        for (const part of parts) sent.write(part);
        sent.end();
      });
    expect((await send("sync/push", Array(10).fill("x".repeat(10_000)))).status).toBe(401);
    // Some proxies never say it, and Claude still has to get in.
    const { status, body } = await send("oauth/token", ['{"grant_type":', '"something"}']);
    expect(status).toBe(400);
    expect(JSON.parse(body)).toEqual({ error: "unsupported_grant_type" });
  });

  it("of a device whose access was taken away still says so", async () => {
    const lost = await workspace.addMember("human", "Lost");
    await workspace.sql.query("update session set revoked_at = now() where actor_id = $1", [
      lost.actor.id,
    ]);
    const answer = await post("sync/push", "x".repeat(100_000), {
      authorization: `Bearer ${lost.token}`,
    });
    expect(answer.status).toBe(401);
    expect(await answer.json()).toEqual({ accessEnded: true });
  });

  it("is refused if a page from elsewhere sends it, also in browsers that do not say so", async () => {
    const cookie = `unite_session=${anna.token}`;
    const statusFrom = async (origin: string, more = {}) =>
      (await post("sync/push", '{"mutations":[]}', { cookie, origin, ...more })).status;
    for (const origin of ["https://evil.example", "http://127.0.0.1:1", "null"]) {
      expect(await statusFrom(origin), origin).toBe(403);
    }
    expect(await statusFrom(workspace.url)).toBe(200);
    // The address from the settings, although the proxy tells another one.
    expect(await statusFrom("http://localhost:3000")).toBe(200);
    const behindProxy = { "x-forwarded-host": "unite.example.org" };
    expect(await statusFrom("https://unite.example.org", behindProxy)).toBe(200);
    // No page can send a token of its own.
    const program = { ...signedIn(), origin: "https://claude.ai" };
    expect((await post("sync/push", '{"mutations":[]}', program)).status).toBe(200);
  });
});

describe("the live connection", () => {
  const connect = (headers = {}) =>
    new WebSocket(`${workspace.url.replace("http", "ws")}/api/live`, {
      headers: { cookie: `unite_session=${anna.token}`, ...headers },
    });
  const endOf = (socket: WebSocket) =>
    new Promise((resolve) => socket.on("close", (code) => resolve(code)));

  it("is refused to pages from elsewhere", async () => {
    expect(await endOf(connect({ origin: "https://evil.example" }))).toBe(4401);
    const socket = connect({ origin: workspace.url });
    const said: string[] = [];
    socket.on("message", (data) => said.push(String(data)));
    await eventually(() => expect(said.join()).toContain("welcome"));
    socket.close();
  });

  it("takes only short messages", async () => {
    const socket = connect();
    const end = endOf(socket);
    socket.on("open", () => socket.send(JSON.stringify({ event: "x".repeat(70_000) })));
    expect(await end).toBe(1009);
  });
});

describe("an answer", () => {
  it("is for whoever asked, and belongs into no other page", async () => {
    for (const path of ["health", "session", "nothing"]) {
      const { headers } = await fetch(`${workspace.url}/api/${path}`, { headers: signedIn() });
      expect(headers.get("cache-control"), path).toBe("no-store");
      expect(headers.get("x-content-type-options"), path).toBe("nosniff");
      expect(headers.get("cross-origin-resource-policy"), path).toBe("same-origin");
      expect(headers.get("content-security-policy"), path).toContain("default-src 'none'");
    }
  });

  it("leaves the pages of the app what they need", async () => {
    const page = await fetch(`${workspace.url}/tasks`);
    expect(await page.text()).toContain("unite");
    expect(page.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(page.headers.get("cache-control")).toBe("no-cache");
    expect(page.headers.get("referrer-policy")).toBe("same-origin");
  });
});
