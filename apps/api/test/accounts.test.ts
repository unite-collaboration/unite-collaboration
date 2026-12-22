import { randomUUID } from "node:crypto";
import { type Account } from "@unite/contracts";
import { describe, expect, it } from "vitest";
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
} from "./accounts.js";
import { eventually } from "./workspace.js";

describe("a forgotten password", () => {
  it("is replaced through an email, and everybody is signed out", async () => {
    const { email, browser } = await join();
    const other = await signIn(email);
    mailbox.clear();
    const stranger = new Browser();
    const asked = await stranger.call("POST", "account/password/forgot", { email });
    expect(asked.status).toBe(204);
    const token = await mailbox.link(email, "reset-password");
    // Asking alone changes nothing: anybody can do that.
    expect(await browser.check()).toBe(200);
    expect((await signIn(email)).status).toBe(200);

    const input = { token, password: NEW_PASSWORD };
    expect((await stranger.call("POST", "account/password/reset", input)).status).toBe(204);
    expect((await signIn(email)).status).toBe(401);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
    for (const device of [browser, other.browser]) {
      const { status, body } = await device.call("GET", "session");
      expect(status).toBe(401);
      // Work that was not sent yet is still on the devices.
      expect(body.accessEnded).toBeUndefined();
    }
    expect((await stranger.call("POST", "account/password/reset", input)).status).toBe(400);
    await eventually(() =>
      expect(mailbox.to(email).map(({ subject }) => subject)).toEqual([
        "Get back into unite",
        "You have a new way to sign in",
      ]),
    );
  });

  it("looks the same for people who do not exist, are invited or are disabled", async () => {
    const { email } = await join();
    const gone = await join();
    await cli("disable", gone.id);
    const invited = newAddress();
    await invite(invited);
    const unknown = newAddress();
    mailbox.clear();
    for (const address of [unknown, invited, gone.email, email]) {
      const { status, body } = await new Browser().call("POST", "account/password/forgot", {
        email: address,
      });
      expect([status, body]).toEqual([204, undefined]);
    }
    await mailbox.link(email, "reset-password");
    expect(mailbox.mails).toHaveLength(1);
  });

  it("has one link that counts, for one hour", async () => {
    const { email } = await join();
    const visitor = new Browser();
    const ask = async () => {
      mailbox.clear();
      await visitor.call("POST", "account/password/forgot", { email });
      return mailbox.link(email, "reset-password");
    };
    const first = await ask();
    const second = await ask();
    const reset = async (token: string) =>
      (await visitor.call("POST", "account/password/reset", { token, password: NEW_PASSWORD }))
        .status;
    expect(await reset(first)).toBe(400);
    await query("update confirmation set expires_at = expires_at - interval '61 minutes'");
    expect(await reset(second)).toBe(400);
    const third = await ask();
    const results = await Promise.all([reset(third), reset(third), reset(third)]);
    expect(results.sort()).toEqual([204, 400, 400]);
  });

  it("cannot be used to fill a mailbox", async () => {
    const { email } = await join();
    mailbox.clear();
    for (let round = 0; round < 8; round++) {
      const from = new Browser({ "x-forwarded-for": `192.0.2.${round}` });
      expect((await from.call("POST", "account/password/forgot", { email })).status).toBe(204);
    }
    await eventually(() => expect(mailbox.to(email)).toHaveLength(5));
    await new Promise((done) => setTimeout(done, 300));
    expect(mailbox.to(email)).toHaveLength(5);
    const one = new Browser({ "x-forwarded-for": "203.0.113.9" });
    const statuses = [];
    for (let round = 0; round < 21; round++) {
      statuses.push(
        (await one.call("POST", "account/password/forgot", { email: newAddress() })).status,
      );
    }
    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
  });
});

describe("changing the password", () => {
  const change = (browser: Browser, currentPassword = PASSWORD, newPassword = NEW_PASSWORD) =>
    browser.call("POST", "account/password", { proof: { password: currentPassword }, newPassword });

  it("counts only after the email, and then signs out all other devices", async () => {
    const { email, browser } = await join();
    const other = await signIn(email);
    mailbox.clear();
    expect((await change(browser)).status).toBe(204);
    const token = await mailbox.link(email, "confirm-password");
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(401);
    expect((await signIn(email)).status).toBe(200);
    // On the phone where the email arrived, for example, where nobody is signed in.
    const phone = new Browser();
    expect((await phone.call("POST", "account/password/confirm", { token })).status).toBe(204);
    expect(phone.cookie).toBe("");
    expect(await browser.check()).toBe(200);
    expect(await other.browser.check()).toBe(401);
    expect((await signIn(email)).status).toBe(401);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
    expect((await phone.call("POST", "account/password/confirm", { token })).status).toBe(400);
    await eventually(() => expect(mailbox.to(email)).toHaveLength(2));
  });

  it("needs the current one, which cannot be guessed on a device left open", async () => {
    const { browser } = await join();
    mailbox.clear();
    // Not 401: that would sign the device out.
    for (let round = 0; round < 10; round++) {
      expect((await change(browser, "wrong password here")).status).toBe(400);
    }
    expect((await change(browser)).status).toBe(429);
    expect(await browser.check()).toBe(200);
    expect(mailbox.mails).toEqual([]);
  });

  it("refuses the same one again", async () => {
    const { browser } = await join();
    expect((await change(browser, PASSWORD, PASSWORD)).status).toBe(400);
  });

  it("signs out everywhere if the device that asked is gone by then", async () => {
    const { email, browser } = await join();
    const other = await signIn(email);
    await change(browser);
    const token = await mailbox.link(email, "confirm-password");
    await browser.call("DELETE", "session");
    await new Browser().call("POST", "account/password/confirm", { token });
    expect(await other.browser.check()).toBe(401);
  });

  it("does not come from a device that is signed out meanwhile", async () => {
    const { email, browser } = await join();
    const thief = await signIn(email);
    const [mine, theirs] = await Promise.all([
      (async () => {
        await browser.call("POST", "account/password/forgot", { email });
        const token = await mailbox.link(email, "reset-password");
        return browser.call("POST", "account/password/reset", { token, password: NEW_PASSWORD });
      })(),
      change(thief.browser, PASSWORD, "words of some thief"),
    ]);
    expect(mine.status).toBe(204);
    expect([204, 400, 401, 409]).toContain(theirs.status);
    // Whatever came first: once the reset is through, no link from before counts.
    const { rows } = await query(
      "select count(*)::int as n from confirmation c join account a using (actor_id) where a.email = $1",
      [email],
    );
    expect(rows).toEqual([{ n: 0 }]);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
  });
});

describe("changing the email address", () => {
  const change = (browser: Browser, email: string, currentPassword = PASSWORD) =>
    browser.call("POST", "account/email", { proof: { password: currentPassword }, email });
  const accountOf = async (browser: Browser) =>
    (await browser.call("GET", "account")).body.account as Account;

  it("counts once the new one is confirmed, and tells the old one", async () => {
    const { email, browser, id } = await join();
    const next = newAddress();
    mailbox.clear();
    expect((await change(browser, next.toUpperCase())).status).toBe(204);
    const token = await mailbox.link(next, "confirm-email");
    expect(await accountOf(browser)).toMatchObject({ email, pendingEmail: next });
    await eventually(() =>
      expect(mailbox.to(email)[0]?.subject).toBe("Your email address is about to change"),
    );
    // The old mailbox hears of it, but cannot confirm it.
    expect(mailbox.to(email)[0]?.text).not.toContain(token);
    expect((await signIn(next)).status).toBe(401);
    expect((await signIn(email)).status).toBe(200);

    expect((await new Browser().call("POST", "account/email/confirm", { token })).status).toBe(204);
    expect(await accountOf(browser)).toMatchObject({ email: next, pendingEmail: null });
    expect((await signIn(email)).status).toBe(401);
    const again = await signIn(next);
    expect((await again.browser.call("GET", "session")).body.id).toBe(id);
    await eventually(() =>
      expect(mailbox.to(email).at(-1)?.subject).toBe("Your email address was changed"),
    );
    expect((await new Browser().call("POST", "account/email/confirm", { token })).status).toBe(400);
    // The old address is free again.
    await invite(email);
  });

  it("needs the current password and an address that is free", async () => {
    const { email, browser } = await join();
    const other = await join();
    expect((await change(browser, newAddress(), "wrong password here")).status).toBe(400);
    expect((await change(browser, email)).status).toBe(400);
    expect((await change(browser, "nonsense")).status).toBe(400);
    expect((await change(browser, other.email.toUpperCase())).status).toBe(409);
  });

  it("can be cancelled, and only the newest counts", async () => {
    const { email, browser } = await join();
    const [one, two] = [newAddress(), newAddress()];
    await change(browser, one);
    const first = await mailbox.link(one, "confirm-email");
    await change(browser, two);
    const second = await mailbox.link(two, "confirm-email");
    const confirm = async (token: string) =>
      (await browser.call("POST", "account/email/confirm", { token })).status;
    expect(await confirm(first)).toBe(400);
    expect((await browser.call("DELETE", "account/email")).status).toBe(204);
    expect(await confirm(second)).toBe(400);
    expect(await accountOf(browser)).toMatchObject({ email, pendingEmail: null });
  });

  it("goes to one person when two want the same, or one is invited there", async () => {
    const [a, b] = [await join(), await join()];
    const wanted = newAddress();
    await change(a.browser, wanted);
    const first = await mailbox.link(wanted, "confirm-email");
    mailbox.clear();
    await change(b.browser, wanted);
    const second = await mailbox.link(wanted, "confirm-email");
    const invited = await invite(wanted);
    const results = await Promise.all(
      [first, second].map((token) =>
        new Browser().call("POST", "account/email/confirm", { token }),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
    // The invitation would lead to a second person with this address.
    const { status } = await new Browser().call("POST", "session/invited", {
      token: invited.token,
      name: "Third",
      password: PASSWORD,
    });
    expect(status).toBe(400);
    const { rows } = await query("select count(*)::int as n from account where email = $1", [
      wanted,
    ]);
    expect(rows).toEqual([{ n: 1 }]);
  });

  it("is refused if somebody joined with it meanwhile", async () => {
    const { email, browser } = await join();
    const wanted = newAddress();
    await change(browser, wanted);
    const token = await mailbox.link(wanted, "confirm-email");
    const invited = await invite(wanted);
    await new Browser().call("POST", "session/invited", {
      token: invited.token,
      name: "Faster",
      password: PASSWORD,
    });
    expect((await browser.call("POST", "account/email/confirm", { token })).status).toBe(409);
    expect(await accountOf(browser)).toMatchObject({ email });
  });
});

describe("links", () => {
  type Kind = "reset" | "password" | "email" | "invitation";
  const kinds: Kind[] = ["reset", "password", "email", "invitation"];
  const use: Record<Kind, (token: string) => Promise<number>> = {
    reset: async (token) =>
      (
        await new Browser().call("POST", "account/password/reset", {
          token,
          password: "third secret of them all",
        })
      ).status,
    password: async (token) =>
      (await new Browser().call("POST", "account/password/confirm", { token })).status,
    email: async (token) =>
      (await new Browser().call("POST", "account/email/confirm", { token })).status,
    invitation: async (token) =>
      (
        await new Browser().call("POST", "session/invited", {
          token,
          name: "Mira",
          password: PASSWORD,
        })
      ).status,
  };

  /** Somebody who has asked for everything at once. */
  async function askForAll() {
    const person = await join();
    const next = newAddress();
    const { browser, email } = person;
    await browser.call("POST", "account/password/forgot", { email });
    await browser.call("POST", "account/password", {
      proof: { password: PASSWORD },
      newPassword: NEW_PASSWORD,
    });
    await browser.call("POST", "account/email", { proof: { password: PASSWORD }, email: next });
    const tokens: Record<Kind, string> = {
      reset: await mailbox.link(email, "reset-password"),
      password: await mailbox.link(email, "confirm-password"),
      email: await mailbox.link(next, "confirm-email"),
      invitation: (await invite(newAddress())).token,
    };
    return { ...person, next, tokens };
  }

  it("work only for what they were made for", async () => {
    const { tokens } = await askForAll();
    for (const made of kinds) {
      for (const used of kinds) {
        if (made !== used) expect(await use[used](tokens[made]), `${made} as ${used}`).toBe(400);
      }
    }
    // Trying them in the wrong place did not use them up.
    expect(await use.email(tokens.email)).toBe(204);
    expect(await use.invitation(tokens.invitation)).toBe(200);
  });

  it("all end with the first change that goes through, whichever it is", async () => {
    const account = ["reset", "password", "email"] as const;
    for (const first of account) {
      const { tokens, email, next } = await askForAll();
      expect(await use[first](tokens[first]), first).toBeLessThan(300);
      for (const later of account) {
        expect(await use[later](tokens[later]), `${later} after ${first}`).toBe(400);
      }
      const right = {
        reset: [email, "third secret of them all"],
        password: [email, NEW_PASSWORD],
        email: [next, PASSWORD],
      }[first] as [string, string];
      for (const address of [email, next]) {
        for (const password of [PASSWORD, NEW_PASSWORD, "third secret of them all"]) {
          const isRight = address === right[0] && password === right[1];
          const { status } = await signIn(address, password);
          expect(status, `${first}: ${address} ${password}`).toBe(isRight ? 200 : 401);
        }
      }
    }
  });

  it("let only one through if all are clicked at once", async () => {
    const { tokens } = await askForAll();
    const results = await Promise.all([
      use.reset(tokens.reset),
      use.password(tokens.password),
      use.email(tokens.email),
    ]);
    expect(results.sort()).toEqual([204, 400, 400]);
  });

  it("all end when somebody is disabled, and do not come back", async () => {
    const { tokens, id, email, browser } = await askForAll();
    await cli("disable", id);
    const check = async () => {
      for (const kind of ["reset", "password", "email"] as const) {
        expect(await use[kind](tokens[kind]), kind).toBe(400);
      }
      expect((await browser.call("GET", "session")).body.accessEnded).toBe(true);
    };
    await check();
    await cli("enable", id);
    await check();
    expect((await signIn(email)).status).toBe(200);
  });

  it("cannot be tried without end", async () => {
    const visitor = new Browser({ "x-forwarded-for": "203.0.113.66" });
    const statuses = [];
    for (let round = 0; round < 61; round++) {
      statuses.push(
        (await visitor.call("POST", "invitations/open", { token: randomUUID() })).status,
      );
    }
    expect(statuses.at(-2)).toBe(400);
    expect(statuses.at(-1)).toBe(429);
  });

  it("lead to the address from the settings, whatever the request says", async () => {
    const { email } = await join();
    mailbox.clear();
    await new Browser().call(
      "POST",
      "account/password/forgot",
      { email },
      { "x-forwarded-host": "evil.example", forwarded: "host=evil.example" },
    );
    await mailbox.link(email, "reset-password");
    expect(mailbox.to(email)[0]?.text).not.toContain("evil");
  });
});
