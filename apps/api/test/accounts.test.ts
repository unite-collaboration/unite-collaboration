import { randomUUID } from "node:crypto";
import { type Account, emailSchema } from "@unite/contracts";
import { describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { AccountsService } from "../src/accounts/accounts.service.js";
import { members } from "../src/accounts/members.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { Browser, cli, google, join, newUser, query, signIn, workspace } from "./accounts.js";

const accountOf = async (browser: Browser) =>
  (await browser.call("GET", "account")).body.account as Account | null;
const countPeople = async () =>
  (await query("select count(*)::int as n from actor where kind = 'human'")).rows[0].n as number;
const refreshTokenOf = async (id: string) =>
  (await query("select refresh_token from account where actor_id = $1", [id])).rows[0]
    ?.refresh_token as string | null;

describe("joining", () => {
  it("is open to everybody in a company, and to single people", async () => {
    for (const user of [
      newUser(),
      newUser({ email: "ben@second.example", hd: "SECOND.example" }),
      newUser({ email: "guest@gmail.com", hd: undefined }),
      newUser({ email: "Guest@Partner.example", hd: "partner.example" }),
    ]) {
      const { page, browser } = await signIn(user);
      expect(page, user.email).toBe("signed-in");
      expect((await accountOf(browser))?.email).toBe(user.email.toLowerCase());
    }
  });

  it("is refused to everybody else, also with an address that looks right", async () => {
    const before = await countPeople();
    for (const user of [
      newUser({ email: "eve@gmail.com", hd: undefined }),
      newUser({ email: "eve@evil.example", hd: "evil.example" }),
      newUser({ email: "eve@sub.example.org", hd: "sub.example.org" }),
      newUser({ email: "colleague@partner.example", hd: "partner.example" }),
      // Anybody can make such an account, and keeps it after leaving the company.
      newUser({ email: "former@example.org", hd: undefined }),
      newUser({ email: "guest@partner.example", hd: undefined }),
    ]) {
      const { page, browser } = await signIn(user);
      expect(page, user.email).toBe("sign-in/not-a-member");
      expect(browser.token).toBe("");
    }
    expect(await countPeople()).toBe(before);
  });

  it("shows the new person to the others right away", async () => {
    const { browser } = await join();
    await join({ name: "  Mira \n Berg " });
    const { body } = await browser.call("GET", "sync/pull?cursor=0");
    expect(body.actors.map(({ name }: { name: string }) => name)).toContain("Mira Berg");
  });

  it("finds a name for whoever has none at Google", async () => {
    const { browser } = await join({ name: " ", email: "no.name@example.org" });
    expect((await browser.call("GET", "session")).body.name).toBe("no.name");
  });

  it("makes one person, also when they come from several devices at once", async () => {
    const user = newUser();
    const before = await countPeople();
    const pages = await Promise.all(Array.from({ length: 4 }, () => signIn(user)));
    expect(pages.map(({ page }) => page)).toEqual(Array(4).fill("signed-in"));
    expect(await countPeople()).toBe(before + 1);
  });

  it("depends on a setting that has to make sense", () => {
    const { MEMBERS } = process.env;
    for (const wrong of [
      "",
      " , ",
      "example",
      "Anna <anna@example.org>",
      "example.org gmail.com",
    ]) {
      process.env.MEMBERS = wrong;
      expect(members, wrong).toThrow("MEMBERS");
    }
    process.env.MEMBERS = "gmail.com";
    expect(members).toThrow("everybody");
    process.env.MEMBERS = "@Example.org,anna@gmail.com, ";
    expect(members()).toEqual({ domains: ["example.org"], addresses: ["anna@gmail.com"] });
    process.env.MEMBERS = MEMBERS;
  });
});

describe("who can join", () => {
  it("is shown to members, and to nobody else", async () => {
    const browser = new Browser();
    expect((await browser.call("GET", "account/joining")).status).toBe(401);
    await browser.signIn(newUser());
    expect((await browser.call("GET", "account/joining")).body).toEqual(members());
  });
});

describe("who somebody is", () => {
  it("depends on the Google account, not on its address", async () => {
    const { user, id } = await join();
    const renamed = { ...user, email: `new.${user.email}` };
    const { browser: other } = await signIn(renamed);
    expect((await other.call("GET", "session")).body.id).toBe(id);
    expect((await accountOf(other))?.email).toBe(renamed.email);
  });

  it("comes with the name from Google, also after it has changed there", async () => {
    const { user, id, browser } = await join();
    const { body } = await browser.call("GET", "sync/pull?cursor=0");
    expect(JSON.stringify(body.actors)).not.toContain("Mira Newname");
    await signIn({ ...user, name: " Mira  Newname " });
    const nameOf = async () => (await browser.call("GET", "session")).body;
    expect(await nameOf()).toMatchObject({ id, name: "Mira Newname" });
    // Nobody loses their name because Google has none.
    await signIn({ ...user, name: undefined });
    expect(await nameOf()).toMatchObject({ id, name: "Mira Newname" });
  });

  it("does not go to somebody who gets the address later", async () => {
    const { user } = await join();
    const next = { ...user, sub: randomUUID() };
    expect((await signIn(next)).page).toBe("sign-in/other-account");
  });

  it("stays when an address is still taken", async () => {
    const [a, b] = [await join(), await join()];
    const { page, browser } = await signIn({ ...a.user, email: b.email });
    expect(page).toBe("signed-in");
    expect((await browser.call("GET", "session")).body.id).toBe(a.id);
    expect((await accountOf(browser))?.email).toBe(a.email);
  });

  it("is found by the address for people from before", async () => {
    const old = await workspace.addMember("human", "From before");
    const user = newUser();
    await query("insert into account (actor_id, email) values ($1, $2)", [
      old.actor.id,
      user.email,
    ]);
    const { browser } = await signIn(user);
    expect((await browser.call("GET", "session")).body).toMatchObject({
      id: old.actor.id,
      name: "Mira",
    });
  });

  it("can be told by people from before who are still signed in, whatever their address was", async () => {
    for (const email of ["private@elsewhere.example", undefined]) {
      const old = await workspace.addMember("human", "From before");
      if (email) {
        await query("insert into account (actor_id, email) values ($1, $2)", [old.actor.id, email]);
      }
      const browser = new Browser();
      browser.cookies.set("unite_session", old.token);
      expect((await accountOf(browser))?.permissions ?? null).toBeNull();
      const user = newUser();
      expect(await browser.signIn(user, { allow: true })).toBe("signed-in");
      expect((await browser.call("GET", "session")).body.id).toBe(old.actor.id);
      expect(await accountOf(browser)).toMatchObject({ email: user.email });
      // The access from before is replaced.
      const before = new Browser();
      before.cookies.set("unite_session", old.token);
      expect(await before.check()).toBe(401);
    }
  });
});

describe("what somebody allows", () => {
  it("is up to them, and can be changed later", async () => {
    const user = newUser();
    const browser = new Browser();
    expect(await browser.signIn(user, { without: ["gmail.readonly", "calendar.events"] })).toBe(
      "signed-in",
    );
    expect((await accountOf(browser))?.permissions).toEqual(["read_calendars"]);
    expect(await browser.signIn(user, { allow: true })).toBe("signed-in");
    expect((await accountOf(browser))?.permissions).toEqual([
      "read_mail",
      "read_calendars",
      "write_events",
    ]);
  });

  it("asks for the same person again, and takes nobody else", async () => {
    const { browser, id, email } = await join();
    const address = new URL(await browser.follow("session/google?allow=true"));
    expect(address.searchParams.get("prompt")).toBe("consent");
    expect(address.searchParams.get("login_hint")).toBe(email);
    const before = await countPeople();
    const other = await join();
    for (const user of [other.user, newUser()]) {
      expect(await browser.signIn(user, { allow: true })).toBe("sign-in/other-account");
    }
    expect(await countPeople()).toBe(before + 1);
    expect((await browser.call("GET", "session")).body.id).toBe(id);
  });

  it("stays when somebody signs in again, although Google does not repeat it", async () => {
    const { user, id } = await join();
    const token = await refreshTokenOf(id);
    expect(token).toBeTruthy();
    const { browser } = await signIn(user);
    expect(await refreshTokenOf(id)).toBe(token);
    expect((await accountOf(browser))?.permissions).toHaveLength(3);
  });

  it("is asked for once more if Google gives no lasting access at first", async () => {
    const user = newUser();
    google.remember(user);
    const { page, browser } = await signIn(user);
    expect(page).toBe("signed-in");
    expect((await accountOf(browser))?.permissions).toHaveLength(3);
    expect((await browser.call("GET", "account/sessions")).body).toHaveLength(1);
  });
});

describe("on the server", () => {
  it("takes access away, also at Google, and gives it back", async () => {
    const { user, id, browser } = await join();
    const agent = await workspace.app.get(ActorsService).createAgent("Claude", id);
    const token = await refreshTokenOf(id);
    await cli("disable", id);
    expect((await browser.call("GET", "session")).body.accessEnded).toBe(true);
    expect(google.revoked).toContain(token);
    expect(await refreshTokenOf(id)).toBeNull();
    const own = { authorization: `Bearer ${agent.token}` };
    expect((await new Browser().call("GET", "session", undefined, own)).status).toBe(401);
    expect((await signIn(user)).page).toBe("sign-in/disabled");
    expect(await refreshTokenOf(id)).toBeNull();
    await cli("enable", id);
    expect(await browser.check()).toBe(401);
    const { page, browser: again } = await signIn(user);
    expect(page).toBe("signed-in");
    expect((await accountOf(again))?.permissions).toHaveLength(3);
  });

  it("lets people delete their own account, and keeps what they made", async () => {
    const { user, id, browser } = await join({ name: "Leaving" });
    const { browser: other } = await signIn(user);
    const { browser: colleague, id: colleagueId } = await join();
    const agent = await workspace.app.get(ActorsService).createAgent("Claude", id);
    const token = await refreshTokenOf(id);
    const taskId = randomUUID();
    const task = { op: "create", type: "task", entityId: taskId, data: { title: "Stays" } };
    await browser.call("POST", "sync/push", { mutations: [{ id: randomUUID(), ...task }] });

    expect((await browser.call("DELETE", "account")).status).toBe(204);
    for (const device of [browser, other]) {
      expect((await device.call("GET", "session")).body.accessEnded).toBe(true);
    }
    const own = { authorization: `Bearer ${agent.token}` };
    expect((await new Browser().call("GET", "session", undefined, own)).status).toBe(401);
    expect(google.revoked).toContain(token);
    for (const table of ["account", "actor_photo", "agent_code"]) {
      const column = table === "agent_code" ? "owner_id" : "actor_id";
      const { rowCount } = await query(`select from ${table} where ${column} = $1`, [id]);
      expect(rowCount, table).toBe(0);
    }
    const { body } = await colleague.call("GET", "sync/pull?cursor=0");
    expect(body.entities).toContainEqual(expect.objectContaining({ id: taskId, createdBy: id }));
    expect(body.actors).toContainEqual(
      expect.objectContaining({ id, name: "Leaving", disabled: true }),
    );
    expect(await colleague.check()).toBe(200);
    expect(colleagueId).not.toBe(id);

    // Whoever comes back is somebody new.
    const { page, browser: again } = await signIn(user);
    expect(page).toBe("signed-in");
    expect((await again.call("GET", "session")).body.id).not.toBe(id);
  });

  it("takes access away even if Google cannot be reached", async () => {
    const { id, browser } = await join();
    google.fail(true);
    expect((await cli("disable", id)).failed).toBe(false);
    expect(await browser.check()).toBe(401);
    expect(await refreshTokenOf(id)).toBeNull();
  });

  it("moves a person to another Google account", async () => {
    const { user, id } = await join();
    const next = newUser();
    expect((await cli("set-email", next.email.toUpperCase(), id)).output).toContain(next.email);
    const { browser } = await signIn(next);
    expect((await browser.call("GET", "session")).body.id).toBe(id);
    // Whoever still has the old account is somebody new.
    const { browser: old } = await signIn(user);
    expect((await old.call("GET", "session")).body.id).not.toBe(id);
    const other = await join();
    expect(await cli("set-email", other.email, id)).toMatchObject({ failed: true });
    const { actor } = await workspace.addMember("human", "Without account");
    const third = newUser();
    await cli("set-email", third.email, "Without", "account");
    const { browser: found } = await signIn(third);
    expect((await found.call("GET", "session")).body.id).toBe(actor.id);
    expect((await cli("list")).output).toContain(`Mira  ${third.email}`);
  });

  it("signs out whoever is not in MEMBERS any more, until they are in there again", async () => {
    const second = { hd: "second.example" };
    const user = newUser({ email: `gone.${randomUUID()}@second.example`, ...second });
    const unsure = newUser({ email: `unsure.${randomUUID()}@second.example`, ...second });
    const { browser, id } = await join(user);
    const { browser: other, id: otherId } = await join(unsure);
    const { browser: colleague } = await join();
    const { browser: byHand, id: byHandId } = await join(
      newUser({ email: `hand.${randomUUID()}@second.example`, ...second }),
    );
    await cli("disable", byHandId);
    const agent = await workspace.app.get(ActorsService).createAgent("Claude", otherId);
    const own = { authorization: `Bearer ${agent.token}` };
    const token = await refreshTokenOf(id);
    // From before unite kept it.
    await query("update account set company = null where actor_id = $1", [otherId]);

    const said = vi.spyOn(console, "warn").mockImplementation(() => {});
    const accounts = workspace.app.get(AccountsService);
    try {
      await accounts.endFormerMembers();
      expect(await browser.check()).toBe(200);
      // Nobody at all is a mistake.
      vi.stubEnv("MEMBERS", "elsewhere.example");
      await accounts.endFormerMembers();
      expect(said.mock.calls.join()).toContain("looks like a mistake");
      expect(await browser.check()).toBe(200);

      vi.stubEnv("MEMBERS", "example.org");
      await accounts.endFormerMembers();
      expect(await colleague.check()).toBe(200);
      expect((await browser.call("GET", "session")).body.accessEnded).toBe(true);
      expect(google.revoked).toContain(token);
      expect((await signIn(user)).page).toBe("sign-in/not-a-member");
      // They only have to sign in again, so their device keeps what it has.
      expect(await other.check()).toBe(401);
      expect((await other.call("GET", "session")).body.accessEnded).not.toBe(true);
      expect((await new Browser().call("GET", "session", undefined, own)).status).toBe(401);
      expect((await signIn(unsure)).page).toBe("sign-in/not-a-member");
    } finally {
      vi.unstubAllEnvs();
      said.mockRestore();
    }
    for (const [each, actorId] of [
      [user, id],
      [unsure, otherId],
    ] as const) {
      const { page, browser: again } = await signIn(each);
      expect(page).toBe("signed-in");
      expect((await again.call("GET", "session")).body.id).toBe(actorId);
    }
    expect((await new Browser().call("GET", "session", undefined, own)).status).toBe(200);
    expect(await byHand.check()).toBe(401);
    const [{ disabled }] = (
      await query("select disabled_at is not null as disabled from actor where id = $1", [byHandId])
    ).rows;
    expect(disabled).toBe(true);
  });

  it("goes by what Google says about the company, whatever the address is", async () => {
    const { browser } = await join(
      newUser({ email: `alias.${randomUUID()}@other-domain.example`, hd: "example.org" }),
    );
    await workspace.app.get(AccountsService).endFormerMembers();
    expect(await browser.check()).toBe(200);
  });

  it("explains what is wrong", async () => {
    const { id } = await join({ name: "Twin" });
    await join({ name: "Twin" });
    for (const args of [
      [],
      ["nonsense"],
      ["constructor"],
      ["set-email", "no-address", "Name"],
      ["set-email", "a@example.org"],
      ["set-email", "a@example.org", "Nobody at all"],
      ["disable"],
      ["disable", "Nobody at all"],
      ["disable", "Twin"],
      ["new-token", id],
    ]) {
      const { failed, output } = await cli(...args);
      expect(failed, args.join(" ")).toBe(true);
      expect(output).not.toContain("    at ");
    }
  });
});

describe("who may do what", () => {
  const routes = [
    ["GET", "account"],
    ["PATCH", "account", { emailAlerts: false }],
    ["GET", `correspondence/${randomUUID()}`],
    ["GET", "account/sessions"],
    ["DELETE", "account/sessions"],
    ["DELETE", `account/sessions/${randomUUID()}`],
    ["GET", "push"],
    ["DELETE", "push"],
  ] as const;

  it("keeps strangers and agents away from accounts", async () => {
    const { id } = await join();
    const agent = await workspace.app.get(ActorsService).createAgent("Claude", id);
    for (const [method, path, body] of routes) {
      expect((await new Browser().call(method, path, body)).status, path).toBe(401);
      const wrong = { authorization: "Bearer unites_wrong" };
      expect((await new Browser().call(method, path, body, wrong)).status, path).toBe(401);
      const own = { authorization: `Bearer ${agent.token}` };
      expect((await new Browser().call(method, path, body, own)).status, path).toBe(403);
    }
  });

  it("refuses what other websites send, also from the same domain", async () => {
    const { browser } = await join();
    for (const site of ["cross-site", "same-site"]) {
      const headers = { "sec-fetch-site": site };
      expect((await browser.call("DELETE", "account/sessions", undefined, headers)).status).toBe(
        403,
      );
      const socket = new WebSocket(`${workspace.url.replace("http", "ws")}/api/live`, {
        headers: { ...headers, cookie: `unite_session=${browser.token}` },
      });
      expect(await new Promise((done) => socket.on("close", done))).toBe(4401);
    }
  });

  it("lets people change only what is not decided at Google", async () => {
    const { browser } = await join();
    expect((await browser.call("PATCH", "account", { emailAlerts: false })).status).toBe(204);
    expect((await accountOf(browser))?.emailAlerts).toBe(false);
    for (const bad of [{ name: "Chosen here" }, { email: "x@example.org" }, { permissions: [] }]) {
      expect((await browser.call("PATCH", "account", bad)).status).toBe(400);
    }
  });
});

it("treats every way to write an address the same", () => {
  expect(emailSchema.parse("  Mira.Berg@Example.ORG ")).toBe("mira.berg@example.org");
});
