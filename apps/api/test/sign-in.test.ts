import { type DeviceSession, weaknessOf } from "@unite/contracts";
import { describe, expect, it, vi } from "vitest";
import { Limiter, placeOf } from "../src/accounts/limiter.js";
import { hashPassword, verifyPassword } from "../src/accounts/passwords.js";
import {
  Browser,
  cli,
  invite,
  join,
  mailbox,
  NEW_PASSWORD,
  newAddress,
  PASSWORD,
  query,
  signIn,
  workspace,
} from "./accounts.js";
import { Device, eventually } from "./workspace.js";

describe("passwords", () => {
  it("are refused if they are easy to guess, everywhere they can be chosen", async () => {
    const { email, browser } = await join("Mira Berg");
    await browser.call("POST", "account/password/forgot", { email });
    const reset = await mailbox.link(email, "reset-password");
    const invited = await invite(newAddress(), "Mira Berg");
    for (const password of [
      "short",
      "elevenchars",
      "aaaaaaaaaaaaaaaa",
      "abababababababab",
      "abcdefghijklmnop",
      "123456789012",
      "password1234",
      "Passwort2026!",
      "MiraBerg2026",
      "x".repeat(201),
    ]) {
      const statuses = [
        await browser.call("POST", "account/password", {
          proof: { password: PASSWORD },
          newPassword: password,
        }),
        await browser.call("POST", "account/password/reset", { token: reset, password }),
        await new Browser().call("POST", "session/invited", {
          token: invited.token,
          name: "Mira Berg",
          password,
        }),
      ].map(({ status }) => status);
      expect(statuses, password).toEqual([400, 400, 400]);
    }
    // None of that used up the links.
    const good = { token: reset, password: NEW_PASSWORD };
    expect((await browser.call("POST", "account/password/reset", good)).status).toBe(204);
  });

  it("may be whatever else people like", () => {
    const about = ["mira.berg@example.org", "Mira Berg"];
    for (const good of [
      PASSWORD,
      NEW_PASSWORD,
      "Tr0ub4dor&3xyz",
      "пароль из многих слов",
      "🦊🐻🐼🦁🐸 zoo time",
    ]) {
      expect(weaknessOf(good, about), good).toBeUndefined();
    }
    expect(weaknessOf("mira.berg@example.org", about)).toBeDefined();
  });

  it("are stored so that nobody can read them, and checked exactly", async () => {
    const hash = await hashPassword("Straße am Meer 12");
    expect(hash).toMatch(/^scrypt\$17\$8\$1\$/);
    expect(await hashPassword("Straße am Meer 12")).not.toBe(hash);
    expect(await verifyPassword("Straße am Meer 12", hash)).toBe(true);
    // Typed on another keyboard, the same letters consist of other characters.
    const composed = await hashPassword("café am Meer 12");
    expect(await verifyPassword("cafe\u0301 am Meer 12", composed)).toBe(true);
    for (const wrong of ["straße am Meer 12", "Straße am Meer 12 ", "", hash]) {
      expect(await verifyPassword(wrong, hash), wrong).toBe(false);
    }
    expect(await verifyPassword("anything", undefined)).toBe(false);
  });

  it("and links are nowhere in the database", async () => {
    const { email, browser } = await join();
    await browser.call("POST", "account/password/forgot", { email });
    const reset = await mailbox.link(email, "reset-password");
    const { token } = await invite(newAddress());
    const tables = ["actor", "account", "session", "invitation", "confirmation"];
    const contents = await Promise.all(tables.map((name) => query(`select * from ${name}`)));
    const all = JSON.stringify(contents.map(({ rows }) => rows));
    for (const secret of [PASSWORD, reset, token, browser.token]) expect(all).not.toContain(secret);
  });
});

describe("signing in", () => {
  it("answers the same, whatever is wrong", async () => {
    const { email } = await join();
    const gone = await join();
    await cli("disable", gone.id);
    const answers = await Promise.all([
      new Browser().signIn(email, "wrong password here"),
      new Browser().signIn(newAddress()),
      new Browser().signIn(gone.email),
    ]);
    for (const { status, body, response } of answers) {
      expect(status).toBe(401);
      expect(body).toEqual(answers[0]?.body);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("takes as long for somebody who does not exist", async () => {
    const { email } = await join();
    const time = async (address: string) => {
      const started = performance.now();
      await new Browser().signIn(address, "wrong password here");
      return performance.now() - started;
    };
    const times = { known: [] as number[], unknown: [] as number[] };
    for (let round = 0; round < 3; round++) {
      times.known.push(await time(email));
      times.unknown.push(await time(newAddress()));
    }
    // Without the same work, it would be a few milliseconds.
    expect(Math.min(...times.unknown)).toBeGreaterThan(Math.min(...times.known) / 2);
  });

  it("is refused after too many attempts, and only for whoever made them", async () => {
    const { email } = await join();
    const attacker = new Browser({ "x-forwarded-for": "203.0.113.5" });
    const statuses = await Promise.all(
      Array.from({ length: 14 }, () => attacker.signIn(email, "wrong password here")),
    );
    // All at once does not help.
    expect(statuses.filter(({ status }) => status === 401)).toHaveLength(10);
    expect(statuses.filter(({ status }) => status === 429)).toHaveLength(4);
    // Neither does the right password, nor to claim to be somewhere else.
    expect((await attacker.signIn(email)).status).toBe(429);
    const liar = new Browser({ "x-forwarded-for": "198.51.100.77, 203.0.113.5" });
    expect((await liar.signIn(email)).status).toBe(429);
    const owner = new Browser({ "x-forwarded-for": "192.0.2.10" });
    expect((await owner.signIn(email)).status).toBe(200);
  });

  it("is not refused for signing in correctly very often", async () => {
    const { email } = await join();
    for (let round = 0; round < 12; round++) expect((await signIn(email)).status).toBe(200);
  });

  it("limits an address from everywhere, and a place for every address", () => {
    const limiter = new Limiter();
    for (let round = 0; round < 100; round++) limiter.take("signInAs", "a");
    expect(() => limiter.take("signInAs", "a")).toThrow("Too many attempts");
    expect(() => limiter.take("signInAs", "b")).not.toThrow();
    vi.useFakeTimers({ now: Date.now() + 61 * 60_000 });
    expect(() => limiter.take("signInAs", "a")).not.toThrow();
    vi.useRealTimers();
    // One line at home has a whole network of addresses.
    expect(placeOf("2001:db8:1:2:aaaa::1")).toBe(placeOf("2001:db8:1:2:bbbb:1:2:3"));
    expect(placeOf("2001:db8:1:3::1")).not.toBe(placeOf("2001:db8:1:2::1"));
    expect(placeOf("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(placeOf("::1")).toBe("0:0:0:0");
  });

  it("ends with signing out, also for whoever has copied the cookie", async () => {
    const { browser } = await join();
    const thief = new Browser();
    thief.cookie = browser.cookie;
    const { status, response } = await browser.call("DELETE", "session");
    expect(status).toBe(204);
    expect(response.headers.get("clear-site-data")).toBe('"cache"');
    expect(browser.setCookie).toContain("Max-Age=0");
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
    const { email, browser, id } = await join();
    const lost = await signIn(email, PASSWORD, "Lost phone");
    const kept = await signIn(email, PASSWORD, "Tablet");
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

  it("can still be emptied after a new password has signed them out", async () => {
    const { email, browser } = await join();
    const lost = await signIn(email, PASSWORD, "Lost phone");
    await browser.call("POST", "account/password", {
      proof: { password: PASSWORD },
      newPassword: NEW_PASSWORD,
    });
    const token = await mailbox.link(email, "confirm-password");
    await browser.call("POST", "account/password/confirm", { token });
    const [entry] = (await list(browser)).filter(({ signedOut }) => signedOut);
    expect(entry?.userAgent).toBe("Lost phone");
    expect((await lost.browser.call("GET", "session")).body.accessEnded).toBeUndefined();
    expect((await browser.call("DELETE", `account/sessions/${entry?.id}`)).status).toBe(204);
    expect((await lost.browser.call("GET", "session")).body.accessEnded).toBe(true);
  });

  it("are there once, however often somebody signs in", async () => {
    const { email, browser } = await join();
    const old = browser.cookie;
    for (let round = 0; round < 3; round++) await browser.signIn(email);
    expect(await list(browser)).toHaveLength(1);
    const before = new Browser();
    before.cookie = old;
    expect(await before.check()).toBe(401);
  });

  it("of others are out of reach", async () => {
    const [a, b] = [await join(), await join()];
    const [target] = await list(b.browser);
    expect((await a.browser.call("DELETE", `account/sessions/${target?.id}`)).status).toBe(404);
    await a.browser.call("DELETE", "account/sessions");
    expect(await b.browser.check()).toBe(200);
  });

  it("do not stay signed in with an old password that was just being checked", async () => {
    for (let round = 0; round < 4; round++) {
      const { email, browser } = await join();
      await browser.call("POST", "account/password", {
        proof: { password: PASSWORD },
        newPassword: NEW_PASSWORD,
      });
      const token = await mailbox.link(email, "confirm-password");
      const late = new Browser();
      const signingIn = late.signIn(email);
      await new Promise((done) => setTimeout(done, round * 100));
      const confirmed = await browser.call("POST", "account/password/confirm", { token });
      expect(confirmed.status).toBe(204);
      await signingIn;
      expect(await late.check()).toBe(401);
    }
  });
});
