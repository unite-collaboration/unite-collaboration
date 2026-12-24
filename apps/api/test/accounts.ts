import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, vi } from "vitest";
import { Limiter } from "../src/accounts/limiter.js";
import { type GoogleUser, startGoogle } from "./google.js";
import { startWorkspace } from "./workspace.js";

export let google: ReturnType<typeof startGoogle>;
export let workspace: Awaited<ReturnType<typeof startWorkspace>>;

/** A browser: keeps its cookies, and says that it is on the page of the workspace itself. */
export class Browser {
  readonly cookies = new Map<string, string>();
  setCookies: string[] = [];

  constructor(private readonly headers: Record<string, string> = {}) {}

  async call(method: string, path: string, body?: object, headers: Record<string, string> = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await fetch(`${workspace.url}/api/${path}`, {
      method,
      redirect: "manual",
      headers: {
        "sec-fetch-site": "same-origin",
        ...(cookie && { cookie }),
        ...(body && { "content-type": "application/json" }),
        ...this.headers,
        ...headers,
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    this.setCookies = response.headers.getSetCookie();
    for (const each of this.setCookies) {
      const [name = "", value = ""] = (each.split(";")[0] ?? "").split("=");
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined, response };
  }

  /** Follows a link that leads elsewhere, and says where. */
  async follow(path: string) {
    const { status, response } = await this.call("GET", path);
    expect(status).toBe(302);
    return response.headers.get("location") ?? "";
  }

  /** From a click to the page where somebody ends up. */
  async signIn(user: GoogleUser, { allow = false, app = false, without = [] as string[] } = {}) {
    const asked = new URLSearchParams({
      ...(allow && { allow: "true" }),
      ...(app && { app: "true" }),
    });
    let address = await this.follow(`session/google?${asked}`);
    for (let round = 0; address.startsWith("https://accounts.google.com/"); round++) {
      if (round > 1) throw new Error("Goes round in circles");
      const back = google.agree(address, user, without);
      address = await this.follow(app ? await handedOver(back) : back);
    }
    return address.replace("https://unite.example.org/", "");
  }

  /** 200 if signed in. */
  check = async () => (await this.call("GET", "session")).status;
  get token() {
    return this.cookies.get("unite_session") ?? "";
  }
}

/** The way back into an app: through the browser of the system, which has none of its cookies. */
export async function handedOver(back: string) {
  const address = new URL(await new Browser().follow(back));
  expect(address.protocol).toBe("unite:");
  return `session/google/callback${address.search}&app=true`;
}

beforeAll(async () => {
  process.env.PUBLIC_URL = "https://unite.example.org";
  google = startGoogle();
  workspace = await startWorkspace();
});

beforeEach(() => {
  workspace.app.get(Limiter).reset();
  google.fail(false);
});

afterAll(async () => {
  await workspace.stop();
  google.stop();
  delete process.env.PUBLIC_URL;
});

export const query = (text: string, values: unknown[] = []) => workspace.sql.query(text, values);

let count = 0;
/** Somebody who works at the company and has never been here. */
export const newUser = (more: Partial<GoogleUser> = {}): GoogleUser => ({
  sub: randomUUID(),
  email: `person${++count}@example.org`,
  name: "Mira",
  hd: "example.org",
  ...more,
});

/** Somebody who has joined, on their first device. */
export async function join(more: Partial<GoogleUser> = {}) {
  const user = newUser(more);
  const browser = new Browser({ "user-agent": "First" });
  expect(await browser.signIn(user)).toBe("signed-in");
  const { body } = await browser.call("GET", "session");
  return { user, email: user.email, id: body.id as string, browser };
}

export async function signIn(user: GoogleUser, userAgent = "Second") {
  const browser = new Browser({ "user-agent": userAgent });
  return { browser, page: await browser.signIn(user) };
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
