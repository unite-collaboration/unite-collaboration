import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { Account } from "@unite/contracts";
import { describe, expect, it, vi } from "vitest";
import { Limiter } from "../src/accounts/limiter.js";
import {
  Browser,
  cli,
  host,
  invite,
  join,
  linkIn,
  mailbox,
  NEW_PASSWORD,
  newAddress,
  PASSWORD,
  query,
  signIn,
  workspace,
} from "./accounts.js";
import { Authenticator, type Lies } from "./authenticator.js";
import { eventually } from "./workspace.js";

const ask = async (browser: Browser, path: string, body?: object) => {
  const { status, body: options } = await browser.call("POST", path, body);
  expect(status, `${path} ${JSON.stringify(options)}`).toBe(200);
  return options;
};
const accountOf = async (browser: Browser) =>
  (await browser.call("GET", "account")).body.account as Account;

async function enter(phone: Authenticator, lies: Lies = {}, browser = new Browser()) {
  const passkey = phone.get(await ask(browser, "session/passkey/ask"), lies);
  const { status, body } = await browser.call("POST", "session/passkey", { passkey });
  return { status, body, browser, passkey };
}

/** Somebody without a password. */
async function joinWithPasskey(phone = new Authenticator()) {
  const email = newAddress();
  const { token } = await invite(email);
  const browser = new Browser({ "user-agent": "First" });
  const options = await ask(browser, "invitations/passkey", { token, name: "Mira" });
  const passkey = phone.create(options);
  const { status, body } = await browser.call("POST", "session/invited", {
    token,
    name: "Mira",
    passkey,
  });
  expect(status).toBe(200);
  return { email, id: body.id as string, browser, phone };
}

const prove = async (browser: Browser, phone: Authenticator, lies: Lies = {}) => ({
  passkey: phone.get(await ask(browser, "account/proof"), lies),
});

async function add(browser: Browser, proof: object, phone = new Authenticator()) {
  const passkey = phone.create(await ask(browser, "account/passkeys/ask", { proof }));
  expect((await browser.call("POST", "account/passkeys", { passkey })).status).toBe(204);
  return phone;
}

async function resetWith(email: string, choose: (token: string) => Promise<object>) {
  await new Browser().call("POST", "account/password/forgot", { email });
  const token = await mailbox.link(email, "reset-password");
  const way = await choose(token);
  return new Browser().call("POST", "account/password/reset", { token, ...way });
}

const stranger = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
const lies: [string, Lies][] = [
  ["another website", { origin: "https://unite.example.com" }],
  ["another domain", { domain: "example.com" }],
  ["nobody who showed that they are there", { unverified: true }],
  ["another question", { challenge: "bm90IHdoYXQgd2FzIGFza2Vk" }],
];

describe("joining with a passkey", () => {
  it("needs no password, and later no address", async () => {
    const { email, id, browser, phone } = await joinWithPasskey();
    expect(await accountOf(browser)).toMatchObject({
      email,
      hasPassword: false,
      passkeys: [{ userAgent: "First", synced: true, lastUsedAt: null }],
    });
    // The passkey carries the id, so that it says by itself who it is.
    expect(Buffer.from(phone.kept[0]?.user ?? "", "base64url").toString()).toBe(id);
    const { status, body, browser: second } = await enter(phone);
    expect(status).toBe(200);
    expect(body.id).toBe(id);
    expect(second.setCookie).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await accountOf(second)).passkeys[0]?.lastUsedAt).toEqual(expect.any(String));
    for (const password of [PASSWORD, "null", "undefined"]) {
      expect((await signIn(email, password)).status).toBe(401);
    }
    expect((await signIn(email, "")).status).toBe(400);
  });

  it("still needs an email address, which nobody can leave out or lose", async () => {
    for (const input of [
      { name: "Mira" },
      { name: "Mira", email: "" },
      { name: "Mira", email: null },
    ]) {
      expect((await host.call("POST", "invitations", input)).status).toBe(400);
    }
    // It is the one from the invitation, whatever else somebody sends.
    const email = newAddress();
    const { token } = await invite(email);
    const visitor = new Browser();
    const asked = { token, name: "Mira" };
    const passkey = new Authenticator().create(await ask(visitor, "invitations/passkey", asked));
    const other = { ...asked, passkey, email: newAddress() };
    expect((await visitor.call("POST", "session/invited", other)).status).toBe(400);
    expect((await visitor.call("POST", "session/invited", { ...asked, passkey })).status).toBe(200);
    expect((await accountOf(visitor)).email).toBe(email);
    const { id } = (await visitor.call("GET", "session")).body;
    for (const value of ["null", "''"]) {
      const change = query(`update account set email = ${value} where actor_id = $1`, [id]);
      await expect(change).rejects.toThrow();
    }
  });

  it("works once, only for this invitation, and only for what an honest device says", async () => {
    const [mine, other] = [await invite(newAddress()), await invite(newAddress())];
    const visitor = new Browser();
    const start = () => ask(visitor, "invitations/passkey", { token: mine.token, name: "Mira" });
    const accept = async (token: string, passkey: object, more: object = {}) =>
      (await visitor.call("POST", "session/invited", { token, name: "Mira", passkey, ...more }))
        .status;
    for (const [what, lie] of lies) {
      const passkey = new Authenticator().create(await start(), lie);
      expect(await accept(mine.token, passkey), what).toBe(400);
    }
    const phone = new Authenticator();
    expect(await accept(other.token, phone.create(await start()))).toBe(400);
    const both = phone.create(await start());
    expect(await accept(mine.token, both, { password: PASSWORD })).toBe(400);
    expect(
      (await visitor.call("POST", "session/invited", { token: mine.token, name: "Mira" })).status,
    ).toBe(400);
    // A wrong answer used up the question, but not the invitation.
    const good = phone.create(await start());
    expect(await Promise.all([1, 2].map(() => accept(mine.token, good)))).toContain(200);
    expect(await accept(mine.token, good)).toBe(400);
    expect((await enter(phone)).status).toBe(200);
    // Nobody can start with a link that does not exist.
    const nothing = { token: randomUUID(), name: "Mira" };
    expect((await visitor.call("POST", "invitations/passkey", nothing)).status).toBe(400);
  });

  it("keeps people from before there were accounts who they are", async () => {
    const before = await workspace.addMember("human", "Olga");
    const email = newAddress();
    const { output } = await cli("set-email", email, before.actor.id);
    const token = linkIn(output);
    const visitor = new Browser();
    const phone = new Authenticator();
    const options = await ask(visitor, "invitations/passkey", { token, name: "Olga" });
    const passkey = phone.create(options);
    const joined = await visitor.call("POST", "session/invited", { token, name: "Olga", passkey });
    expect(joined.body.id).toBe(before.actor.id);
    expect((await enter(phone)).body.id).toBe(before.actor.id);
  });
});

describe("signing in with a passkey", () => {
  it("refuses everything that is not a fresh answer of the right key", async () => {
    const { phone } = await joinWithPasskey();
    const { phone: other } = await joinWithPasskey();
    const more: [string, Lies][] = [
      ["another key", { signedBy: stranger }],
      ["the wrong kind of answer", { type: "webauthn.create" }],
      ["the name of somebody else", { userHandle: other.kept[0]?.user ?? "" }],
    ];
    for (const [what, lie] of [...lies, ...more]) {
      const { status, browser } = await enter(phone, lie);
      expect(status, what).toBe(401);
      expect(browser.cookie, what).toBe("");
    }
    const { status, passkey, browser } = await enter(phone);
    expect(status).toBe(200);
    expect((await browser.call("POST", "session/passkey", { passkey })).status).toBe(401);
    const unknown = new Authenticator();
    unknown.create({ rp: { id: "localhost" }, user: { id: "eA" }, challenge: "eA" });
    expect((await enter(unknown)).status).toBe(401);
    for (const nonsense of [{}, { passkey: {} }, { passkey: { ...passkey, id: "%%" } }, []]) {
      expect((await browser.call("POST", "session/passkey", nonsense)).status).toBe(400);
    }
    const broken = structuredClone(passkey);
    broken.response.clientDataJSON = "bnVsbA";
    expect((await browser.call("POST", "session/passkey", { passkey: broken })).status).toBe(401);
  });

  it("refuses an answer that comes too late", async () => {
    const { phone } = await joinWithPasskey();
    const browser = new Browser();
    const passkey = phone.get(await ask(browser, "session/passkey/ask"));
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 + 1 });
    try {
      expect((await browser.call("POST", "session/passkey", { passkey })).status).toBe(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it("notices when a key that cannot be on two devices was copied", async () => {
    const { phone, browser } = await joinWithPasskey(new Authenticator(false));
    expect((await accountOf(browser)).passkeys[0]?.synced).toBe(false);
    expect((await enter(phone)).status).toBe(200);
    expect((await enter(phone)).status).toBe(200);
    expect((await enter(phone, { counter: 1 })).status).toBe(401);
    expect((await enter(phone)).status).toBe(200);
  });

  it("does not work for people who are disabled, and works again afterwards", async () => {
    const { phone, id } = await joinWithPasskey();
    await cli("disable", id);
    expect((await enter(phone)).status).toBe(401);
    await cli("enable", id);
    expect((await enter(phone)).status).toBe(200);
  });

  it("says nothing about who has an account, and does not come from other websites", async () => {
    const options = await ask(new Browser(), "session/passkey/ask");
    expect(options.allowCredentials ?? []).toEqual([]);
    const { phone } = await joinWithPasskey();
    const elsewhere = new Browser({ "sec-fetch-site": "cross-site" });
    const passkey = phone.get(await ask(new Browser(), "session/passkey/ask"));
    expect((await elsewhere.call("POST", "session/passkey", { passkey })).status).toBe(403);
  });

  it("cannot be tried without end, and correct ones do not count", async () => {
    const { phone } = await joinWithPasskey();
    const visitor = () => new Browser({ "x-forwarded-for": "203.0.113.77" });
    for (let round = 0; round < 3; round++) {
      expect((await enter(phone, {}, visitor())).status).toBe(200);
    }
    const limiter = workspace.app.get(Limiter);
    for (let round = 0; round < 100; round++) limiter.take("signInFrom", "203.0.113.77");
    expect((await enter(phone, {}, visitor())).status).toBe(429);
    expect((await enter(phone)).status).toBe(200);
  });
});

describe("the passkeys of a person", () => {
  it("can be added with the password, and the mailbox hears of it", async () => {
    const { email, browser, id } = await join();
    mailbox.clear();
    const phone = await add(browser, { password: PASSWORD });
    await eventually(() => expect(mailbox.to(email)[0]?.subject).toBe("A passkey was added"));
    expect((await enter(phone)).body.id).toBe(id);
    expect((await signIn(email)).status).toBe(200);
    // Another one, shown with the first. The browser is told which are there already.
    const proof = await prove(browser, phone);
    const options = await ask(browser, "account/passkeys/ask", { proof });
    expect(options.excludeCredentials.map((each: { id: string }) => each.id)).toEqual([
      phone.kept[0]?.id,
    ]);
    const key = new Authenticator(false);
    const passkey = key.create(options);
    expect((await browser.call("POST", "account/passkeys", { passkey })).status).toBe(204);
    expect((await accountOf(browser)).passkeys).toHaveLength(2);
    for (const each of [phone, key]) expect((await enter(each)).body.id).toBe(id);
  });

  it("need a proof, which is only good for its person and once", async () => {
    const { browser } = await join();
    const phone = await add(browser, { password: PASSWORD });
    const [mine] = (await accountOf(browser)).passkeys;
    const other = await joinWithPasskey();
    const used = await prove(browser, phone);
    await ask(browser, "account/passkeys/ask", { proof: used });
    const signedIn = phone.get(await ask(browser, "session/passkey/ask"));
    const proofs: [string, object | undefined][] = [
      ["nothing", undefined],
      ["an empty one", {}],
      ["a wrong password", { password: "wrong password here" }],
      ["both", { password: PASSWORD, ...(await prove(browser, phone)) }],
      ["one that was used", used],
      ["one for signing in", { passkey: signedIn }],
      ["one of somebody else", await prove(other.browser, other.phone)],
      ["one of somebody else, asked here", await prove(browser, other.phone)],
      ...(await Promise.all(
        lies.map(
          async ([what, lie]) => [what, await prove(browser, phone, lie)] as [string, object],
        ),
      )),
    ];
    for (const [what, proof] of proofs) {
      workspace.app.get(Limiter).reset();
      for (const [path, more] of [
        ["passkeys/ask", {}],
        [`passkeys/${mine?.id}/remove`, {}],
        ["password/remove", {}],
        ["password", { newPassword: NEW_PASSWORD }],
        ["email", { email: newAddress() }],
      ] as const) {
        const { status } = await browser.call("POST", `account/${path}`, { proof, ...more });
        expect(status, `${path} with ${what}`).toBe(400);
      }
    }
    // A proof is no sign-in either.
    const { passkey } = await prove(browser, phone);
    expect((await new Browser().call("POST", "session/passkey", { passkey })).status).toBe(401);
    expect(await accountOf(browser)).toMatchObject({
      hasPassword: true,
      passkeys: [{ id: mine?.id }],
    });
  });

  it("are not stored without the question, for others, or twice", async () => {
    const { browser } = await join();
    const other = await join();
    const phone = new Authenticator();
    const store = async (by: Browser, passkey: object) =>
      (await by.call("POST", "account/passkeys", { passkey })).status;
    const start = () => ask(browser, "account/passkeys/ask", { proof: { password: PASSWORD } });
    expect(await store(other.browser, phone.create(await start()))).toBe(400);
    for (const [what, lie] of lies) {
      expect(await store(browser, phone.create(await start(), lie)), what).toBe(400);
    }
    const passkey = phone.create(await start());
    expect(await store(browser, passkey)).toBe(204);
    expect(await store(browser, passkey)).toBe(400);
    expect((await accountOf(browser)).passkeys).toHaveLength(1);
    expect((await accountOf(other.browser)).passkeys).toHaveLength(0);
  });

  it("can be removed, but never the last way in", async () => {
    const { browser, phone, email } = await joinWithPasskey();
    const [first] = (await accountOf(browser)).passkeys;
    const remove = async (id: string | undefined, proof: object) =>
      (await browser.call("POST", `account/passkeys/${id}/remove`, { proof })).status;
    expect(await remove(first?.id, await prove(browser, phone))).toBe(409);
    const second = await add(browser, await prove(browser, phone));
    const other = await joinWithPasskey();
    const [theirs] = (await accountOf(other.browser)).passkeys;
    expect(await remove(theirs?.id, await prove(browser, phone))).toBe(404);
    // Both at once: one of them has to stay.
    const [, last] = (await accountOf(browser)).passkeys;
    const proofs = [await prove(browser, phone), await prove(browser, second)] as const;
    const results = await Promise.all([remove(first?.id, proofs[0]), remove(last?.id, proofs[1])]);
    expect(results.sort()).toEqual([204, 409]);
    const left = await Promise.all([enter(phone), enter(second)]);
    expect(left.map(({ status }) => status).sort()).toEqual([200, 401]);
    await eventually(() => expect(mailbox.to(email).at(-1)?.subject).toMatch("was removed"));
  });

  it("make a password unnecessary, which can come back through an email", async () => {
    const { browser, email } = await join();
    const removal = async (proof: object) =>
      (await browser.call("POST", "account/password/remove", { proof })).status;
    expect(await removal({ password: PASSWORD })).toBe(409);
    const phone = await add(browser, { password: PASSWORD });
    // Somebody who knew the password asked for another one. That ends with it.
    await browser.call("POST", "account/password", {
      proof: { password: PASSWORD },
      newPassword: "third secret of them all",
    });
    const old = await mailbox.link(email, "confirm-password");
    expect(await removal(await prove(browser, phone))).toBe(204);
    expect(await accountOf(browser)).toMatchObject({ hasPassword: false });
    expect((await signIn(email)).status).toBe(401);
    const confirm = async (token: string) =>
      (await browser.call("POST", "account/password/confirm", { token })).status;
    expect(await confirm(old)).toBe(400);
    // The proof with a password does not work either any more.
    expect(
      (await browser.call("POST", "account/passkeys/ask", { proof: { password: PASSWORD } }))
        .status,
    ).toBe(400);

    mailbox.clear();
    const proof = await prove(browser, phone);
    const change = { proof, newPassword: NEW_PASSWORD };
    expect((await browser.call("POST", "account/password", change)).status).toBe(204);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(401);
    expect(await confirm(await mailbox.link(email, "confirm-password"))).toBe(204);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
    expect((await enter(phone)).status).toBe(200);
  });

  it("also confirm a new email address, and stay with the person", async () => {
    const { browser, phone, id } = await joinWithPasskey();
    const email = newAddress();
    const change = { proof: await prove(browser, phone), email };
    expect((await browser.call("POST", "account/email", change)).status).toBe(204);
    const token = await mailbox.link(email, "confirm-email");
    expect((await browser.call("POST", "account/email/confirm", { token })).status).toBe(204);
    expect((await accountOf(browser)).email).toBe(email);
    expect((await enter(phone)).body.id).toBe(id);
  });

  it("are limited in number", async () => {
    const { browser, id, phone } = await joinWithPasskey();
    await query(
      `insert into passkey (id, actor_id, credential_id, public_key, counter, transports, user_agent, synced)
       select gen_random_uuid(), $1, n || $2, '', 0, '[]', '', true from generate_series(1, 19) n`,
      [id, id],
    );
    const proof = await prove(browser, phone);
    const { status } = await browser.call("POST", "account/passkeys/ask", { proof });
    expect(status).toBe(409);
  });
});

describe("starting over", () => {
  it("with a passkey ends the password, all other passkeys and all sessions", async () => {
    const { browser, email, id } = await join();
    const lost = await add(browser, { password: PASSWORD });
    const found = new Authenticator();
    const { status } = await resetWith(email, async (token) => ({
      passkey: found.create(await ask(new Browser(), "account/password/reset/passkey", { token })),
    }));
    expect(status).toBe(204);
    expect(await browser.check()).toBe(401);
    expect((await signIn(email)).status).toBe(401);
    expect((await enter(lost)).status).toBe(401);
    const entered = await enter(found);
    expect(entered.body.id).toBe(id);
    expect(await accountOf(entered.browser)).toMatchObject({
      hasPassword: false,
      passkeys: [expect.anything()],
    });
  });

  it("with a password ends all passkeys", async () => {
    const { phone, email, browser } = await joinWithPasskey();
    expect((await resetWith(email, async () => ({ password: NEW_PASSWORD }))).status).toBe(204);
    expect((await enter(phone)).status).toBe(401);
    expect(await browser.check()).toBe(401);
    expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
  });

  it("only works with an honest passkey for the same link, and changes nothing otherwise", async () => {
    const { phone, email } = await joinWithPasskey();
    const other = await join();
    const visitor = new Browser();
    const linkFor = async (address: string) => {
      await visitor.call("POST", "account/password/forgot", { email: address });
      return mailbox.link(address, "reset-password");
    };
    const [mine, theirs] = [await linkFor(email), await linkFor(other.email)];
    const start = (token: string) => ask(visitor, "account/password/reset/passkey", { token });
    const reset = async (token: string, passkey: object) =>
      (await visitor.call("POST", "account/password/reset", { token, passkey })).status;
    for (const [what, lie] of lies) {
      const passkey = new Authenticator().create(await start(mine), lie);
      expect(await reset(mine, passkey), what).toBe(400);
    }
    expect(await reset(mine, new Authenticator().create(await start(theirs)))).toBe(400);
    expect((await visitor.call("POST", "account/password/reset", { token: mine })).status).toBe(
      400,
    );
    expect((await enter(phone)).status).toBe(200);
    // Opening the page alone uses up nothing.
    const next = new Authenticator();
    expect(await reset(mine, next.create(await start(mine)))).toBe(204);
    expect(await reset(mine, next.create(await start(theirs)))).toBe(400);
  });

  it("cannot be undone by a device that was just adding a passkey", async () => {
    const { browser, email } = await join();
    const thief = new Authenticator();
    const proof = { password: PASSWORD };
    const passkey = thief.create(await ask(browser, "account/passkeys/ask", { proof }));
    const [reset, added] = await Promise.all([
      resetWith(email, async () => ({ password: NEW_PASSWORD })),
      new Promise((done) => setTimeout(done, 150)).then(() =>
        browser.call("POST", "account/passkeys", { passkey }),
      ),
    ]);
    expect(reset.status).toBe(204);
    // Before or after: either way, it does not let anybody in.
    expect([204, 401]).toContain(added.status);
    expect((await enter(thief)).status).toBe(401);
  });
});

it("keeps strangers and agents away from what belongs to a person", async () => {
  const robot = await workspace.addMember("agent", "Robot");
  const paths = [
    "proof",
    "passkeys/ask",
    "passkeys",
    `passkeys/${randomUUID()}/remove`,
    "password/remove",
  ];
  for (const path of paths) {
    const body = { proof: { password: PASSWORD } };
    expect((await new Browser().call("POST", `account/${path}`, body)).status, path).toBe(401);
    const { status } = await new Browser().call("POST", `account/${path}`, body, {
      authorization: `Bearer ${robot.token}`,
    });
    // What does not fit the shape is refused before it is asked who that is.
    expect([400, 403], path).toContain(status);
  }
  expect(await accountOf(host)).toBeNull();
  const none = await host.call("POST", "account/passkeys/ask", { proof: { password: PASSWORD } });
  expect(none.status).toBe(409);
});
