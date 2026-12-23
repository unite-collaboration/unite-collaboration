import type { DeviceSession } from "@unite/contracts";
import { describe, expect, it, vi } from "vitest";
import { googleClient } from "../src/accounts/google.service.js";
import { Limiter, placeOf } from "../src/accounts/limiter.js";
import { Browser, google, join, newUser, query, signIn, workspace } from "./accounts.js";
import { Device, eventually } from "./workspace.js";

const quietly = async <T>(work: () => Promise<T>) => {
  const silent = vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await work().finally(() => silent.mockRestore());
  return result;
};

describe("signing in with Google", () => {
  it("asks for what unite needs, and keeps the secrets of the way there in the browser", async () => {
    const browser = new Browser();
    const address = new URL(await browser.follow("session/google"));
    expect(address.origin + address.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const asked = Object.fromEntries(address.searchParams);
    expect(asked).toMatchObject({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: "https://unite.example.org/api/session/google/callback",
      response_type: "code",
      access_type: "offline",
      code_challenge_method: "S256",
    });
    expect(asked.scope?.split(" ").sort()).toEqual([
      "email",
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/calendar.readonly",
      "https://www.googleapis.com/auth/gmail.readonly",
      "openid",
      "profile",
    ]);
    // Several can join, so Google must not narrow it down.
    expect(asked.hd).toBeUndefined();
    expect(browser.setCookies[0]).toMatch(
      /^unite_google=\S+; Path=\/api\/session\/google; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/,
    );
    const { verifier } = JSON.parse(
      Buffer.from(browser.cookies.get("unite_google") ?? "", "base64url").toString(),
    );
    expect(address.href).not.toContain(verifier);
    expect(address.href).not.toContain(process.env.GOOGLE_CLIENT_SECRET);
  });

  it("gives the device a cookie, and nothing else that could be read", async () => {
    const user = newUser();
    const browser = new Browser();
    expect(await browser.signIn(user)).toBe("signed-in");
    expect(browser.setCookies[0]).toMatch(
      /^unite_session=unites_\S+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000; Secure$/,
    );
    expect(browser.cookies.has("unite_google")).toBe(false);
    expect((await browser.call("GET", "session")).body).toMatchObject({
      name: "Mira",
      kind: "human",
    });
    const account = await browser.call("GET", "account");
    expect(account.body).toEqual({
      account: {
        email: user.email,
        permissions: ["read_mail", "read_calendars", "write_events"],
        emailAlerts: true,
      },
    });
    const { rows } = await query("select refresh_token from account where email = $1", [
      user.email,
    ]);
    const pulled = await browser.call("GET", "sync/pull?cursor=0");
    for (const { body } of [account, pulled]) {
      expect(JSON.stringify(body)).not.toContain(rows[0].refresh_token);
    }
    expect(JSON.stringify(pulled.body)).not.toContain(user.email);
    const all = await Promise.all(
      ["actor", "account", "session"].map((name) => query(`select * from ${name}`)),
    );
    expect(JSON.stringify(all.map(({ rows }) => rows))).not.toContain(browser.token);
  });

  it("works only for the browser that asked, and once", async () => {
    const user = newUser();
    const mine = new Browser();
    const address = google.agree(await mine.follow("session/google"), user);
    const expired = "https://unite.example.org/#/sign-in/expired";
    // Somebody sends their own link, so that others work in their account without knowing.
    expect(await new Browser().follow(address)).toBe(expired);
    const other = new Browser();
    await other.follow("session/google");
    expect(await other.follow(address)).toBe(expired);
    const cookie = mine.cookies.get("unite_google") ?? "";
    expect(await mine.follow(address)).toBe("https://unite.example.org/#/signed-in");
    mine.cookies.set("unite_google", cookie);
    expect(await mine.follow(address)).toBe(expired);
    other.cookies.set("unite_google", "nonsense");
    expect(await other.follow(address)).toBe(expired);
    expect(other.token).toBe("");
  });

  it("does not believe an ID token that was made for something else", async () => {
    for (const [claims, page] of [
      [{ aud: "another-client" }, "expired"],
      [{ nonce: "another" }, "expired"],
      [{ exp: 1 }, "expired"],
      [{ iss: "https://evil.example" }, "unavailable"],
      [{ email_verified: false }, "unavailable"],
    ] as const) {
      const browser = new Browser();
      google.forgeNext(claims);
      expect(await quietly(() => browser.signIn(newUser()))).toBe(`sign-in/${page}`);
      expect(browser.token).toBe("");
    }
  });

  it("says when somebody changed their mind, or Google is away", async () => {
    const browser = new Browser();
    const state = async () =>
      new URL(await browser.follow("session/google")).searchParams.get("state");
    const back = async (more: string) =>
      (await browser.follow(`session/google/callback?state=${await state()}${more}`)).split(
        "#/",
      )[1];
    expect(await back("&error=access_denied")).toBe("sign-in/cancelled");
    expect(await quietly(() => back("&error=server_error"))).toBe("sign-in/unavailable");
    expect(await quietly(() => back("&code=a&code=b"))).toBe("sign-in/unavailable");
    google.fail(true);
    expect(await quietly(() => browser.signIn(newUser()))).toBe("sign-in/unavailable");
  });

  it("leads back to the address from the settings, whatever the request says", async () => {
    const evil = { "x-forwarded-host": "evil.example", forwarded: "host=evil.example" };
    expect(await new Browser(evil).follow("session/google")).not.toContain("evil");
    expect(await new Browser(evil).follow("session/google/callback")).not.toContain("evil");
  });

  it("is refused after too many attempts, and only for whoever made them", async () => {
    const attacker = new Browser({ "x-forwarded-for": "203.0.113.5" });
    const pages = [];
    for (let round = 0; round < 101; round++) {
      pages.push(await attacker.follow("session/google/callback?state=x&code=x"));
    }
    expect(pages.at(-2)).toContain("expired");
    expect(pages.at(-1)).toContain("too-many");
    const liar = new Browser({ "x-forwarded-for": "198.51.100.77, 203.0.113.5" });
    expect(await liar.signIn(newUser())).toBe("sign-in/too-many");
    expect(await new Browser({ "x-forwarded-for": "192.0.2.10" }).signIn(newUser())).toBe(
      "signed-in",
    );
  });

  it("counts attempts by place", () => {
    const limiter = new Limiter();
    for (let round = 0; round < 100; round++) limiter.take("signInFrom", "a");
    expect(() => limiter.take("signInFrom", "a")).toThrow("Too many attempts");
    expect(() => limiter.take("signInFrom", "b")).not.toThrow();
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000 });
    expect(() => limiter.take("signInFrom", "a")).not.toThrow();
    vi.useRealTimers();
    // One line at home has a whole network of addresses.
    expect(placeOf("2001:db8:1:2:aaaa::1")).toBe(placeOf("2001:db8:1:2:bbbb:1:2:3"));
    expect(placeOf("2001:db8:1:3::1")).not.toBe(placeOf("2001:db8:1:2::1"));
    expect(placeOf("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(placeOf("::1")).toBe("0:0:0:0");
  });

  it("cannot be set up halfway", () => {
    const { GOOGLE_CLIENT_SECRET } = process.env;
    process.env.GOOGLE_CLIENT_SECRET = "";
    expect(googleClient).toThrow("GOOGLE_CLIENT_SECRET");
    process.env.GOOGLE_CLIENT_SECRET = GOOGLE_CLIENT_SECRET;
  });

  it("ends with signing out, also for whoever has copied the cookie", async () => {
    const { browser } = await join();
    const thief = new Browser();
    thief.cookies.set("unite_session", browser.token);
    const { status, response } = await browser.call("DELETE", "session");
    expect(status).toBe(204);
    expect(response.headers.get("clear-site-data")).toBe('"cache"');
    expect(browser.setCookies[0]).toContain("Max-Age=0");
    expect(await thief.check()).toBe(401);
  });

  it("ends after three months without use, or after a year", async () => {
    for (const change of [
      "last_used_at = now() - interval '91 days'",
      "created_at = now() - interval '366 days'",
    ]) {
      const { browser, id } = await join();
      await query(`update session set ${change} where actor_id = $1`, [id]);
      const { status, body } = await browser.call("GET", "session");
      expect(status).toBe(401);
      // Nobody took it away: what is on the device stays.
      expect(body.accessEnded).toBeUndefined();
    }
    const { browser, id } = await join();
    await query(
      "update session set last_used_at = now() - interval '80 days' where actor_id = $1",
      [id],
    );
    expect(await browser.check()).toBe(200);
    const { rows } = await query(
      "select last_used_at > now() - interval '1 minute' as fresh from session where actor_id = $1",
      [id],
    );
    expect(rows).toEqual([{ fresh: true }]);
  });
});

describe("devices", () => {
  const list = async (browser: Browser) =>
    (await browser.call("GET", "account/sessions")).body as DeviceSession[];

  it("are listed, and can be emptied from elsewhere", async () => {
    const { user, browser, id } = await join();
    const lost = await signIn(user, "Lost phone");
    const kept = await signIn(user, "Tablet");
    const sessions = await list(browser);
    expect(sessions.map(({ userAgent, current }) => [userAgent, current]).sort()).toEqual([
      ["First", true],
      ["Lost phone", false],
      ["Tablet", false],
    ]);
    expect(JSON.stringify(sessions)).not.toContain(browser.token);

    const actor = (await browser.call("GET", "session")).body;
    const device = await Device.start(workspace.url, { actor, token: lost.browser.token });
    await device.client.create("task", { title: "Secret plan" });
    await eventually(() => expect(device.client.pendingCount).toBe(0));
    expect(await device.contents()).toContain("Secret plan");
    const target = sessions.find(({ userAgent }) => userAgent === "Lost phone")?.id;
    expect((await browser.call("DELETE", `account/sessions/${target}`)).status).toBe(204);
    // At once: the open connection ends, and with it the copy.
    await eventually(() => expect(device.client.status).toBe("erased"), 3_000);
    expect(await device.databases()).toEqual([]);
    expect(await kept.browser.check()).toBe(200);
    expect(await list(browser)).toHaveLength(2);
    expect((await browser.call("DELETE", `account/sessions/${target}`)).status).toBe(404);

    expect((await browser.call("DELETE", "account/sessions")).status).toBe(204);
    expect((await kept.browser.call("GET", "session")).body).toMatchObject({ accessEnded: true });
    expect(await browser.check()).toBe(200);
    expect((await browser.call("GET", "session")).body.id).toBe(id);
  });

  it("are there once, however often somebody signs in", async () => {
    const { user, browser } = await join();
    const old = browser.token;
    for (let round = 0; round < 3; round++) await browser.signIn(user);
    expect(await list(browser)).toHaveLength(1);
    const before = new Browser();
    before.cookies.set("unite_session", old);
    expect(await before.check()).toBe(401);
  });

  it("of others are out of reach", async () => {
    const [a, b] = [await join(), await join()];
    const [target] = await list(b.browser);
    expect((await a.browser.call("DELETE", `account/sessions/${target?.id}`)).status).toBe(404);
    await a.browser.call("DELETE", "account/sessions");
    expect(await b.browser.check()).toBe(200);
  });
});
