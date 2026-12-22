import type { InvitationSent } from "@unite/contracts";
import { afterAll, beforeAll, beforeEach, expect, vi } from "vitest";
import { Limiter } from "../src/accounts/limiter.js";
import { startMailbox } from "./mailbox.js";
import { startWorkspace } from "./workspace.js";

export let mailbox: Awaited<ReturnType<typeof startMailbox>>;
export let workspace: Awaited<ReturnType<typeof startWorkspace>>;

export const PASSWORD = "gravel lantern 47 otter";
export const NEW_PASSWORD = "seven quiet harbours";

/** A browser: keeps its cookie, and says that it is on the page of the workspace itself. */
export class Browser {
  cookie = "";
  setCookie = "";

  constructor(private readonly headers: Record<string, string> = {}) {}

  async call(method: string, path: string, body?: object, headers: Record<string, string> = {}) {
    const response = await fetch(`${workspace.url}/api/${path}`, {
      method,
      headers: {
        "sec-fetch-site": "same-origin",
        ...(this.cookie && { cookie: this.cookie }),
        ...(body && { "content-type": "application/json" }),
        ...this.headers,
        ...headers,
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const cookie = response.headers.get("set-cookie");
    if (cookie) {
      this.setCookie = cookie;
      this.cookie = cookie.split(";")[0] ?? "";
    }
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined, response };
  }

  signIn = (email: string, password = PASSWORD) =>
    this.call("POST", "session", { email, password });
  /** 200 if signed in. */
  check = async () => (await this.call("GET", "session")).status;
  get token() {
    return this.cookie.split("=")[1] ?? "";
  }
}

beforeAll(async () => {
  mailbox = await startMailbox();
  workspace = await startWorkspace();
});

beforeEach(() => {
  workspace.app.get(Limiter).reset();
  mailbox.refuse(false);
});

afterAll(async () => {
  await workspace.stop();
  await mailbox.stop();
});

export const query = (text: string, values: unknown[] = []) => workspace.sql.query(text, values);
let count = 0;
export const newAddress = () => `person${++count}@example.org`;

/** Somebody who can invite. */
export let host: Browser;
beforeAll(async () => {
  const member = await workspace.addMember("human", "Host");
  host = new Browser();
  host.cookie = `unite_session=${member.token}`;
});

export async function invite(email: string, name = "Mira") {
  const { status, body } = await host.call("POST", "invitations", { email, name });
  expect(status).toBe(201);
  return {
    invitation: body as InvitationSent,
    token: await mailbox.link(email.toLowerCase(), "invitation"),
  };
}

/** Somebody who has joined, on their first device. */
export async function join(name = "Mira") {
  const email = newAddress();
  const { token } = await invite(email, name);
  const browser = new Browser({ "user-agent": "First" });
  const { status, body } = await browser.call("POST", "session/invited", {
    token,
    name,
    password: PASSWORD,
  });
  expect(status).toBe(200);
  return { email, id: body.id as string, browser };
}

export async function signIn(email: string, password = PASSWORD, userAgent = "Second") {
  const browser = new Browser({ "user-agent": userAgent });
  const { status } = await browser.signIn(email, password);
  return { browser, status };
}

export const cli = async (...args: string[]) => {
  const { argv } = process;
  const lines: string[] = [];
  const log = vi.spyOn(console, "log").mockImplementation((line) => void lines.push(String(line)));
  const error = vi
    .spyOn(console, "error")
    .mockImplementation((line) => void lines.push(String(line)));
  process.argv = ["node", "cli", ...args];
  try {
    vi.resetModules();
    await import("../src/cli.js");
  } finally {
    process.argv = argv;
    log.mockRestore();
    error.mockRestore();
  }
  const failed = process.exitCode === 1;
  process.exitCode = undefined;
  return { output: lines.join("\n"), failed };
};
export const linkIn = (output: string) => output.match(/#\/[\w-]+\/([\w-]+)/)?.[1] as string;

/** Continues on another server until the work is done. */
export async function on(other: typeof workspace, work: () => Promise<void>) {
  const main = workspace;
  workspace = other;
  try {
    await work();
  } finally {
    workspace = main;
  }
}
