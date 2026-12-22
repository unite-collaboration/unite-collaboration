import { randomUUID } from "node:crypto";
import { emailSchema, type Invitation } from "@unite/contracts";
import { describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { ActorsService } from "../src/actors/actors.service.js";
import { MailService } from "../src/mail/mail.service.js";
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
  on,
  PASSWORD,
  query,
  signIn,
  workspace,
} from "./accounts.js";
import { startWorkspace } from "./workspace.js";

describe("invitations", () => {
  it("are the only way in", async () => {
    const stranger = new Browser();
    const body = { email: newAddress(), name: "Eve", password: PASSWORD };
    const tries = [
      ["POST", "session", { email: body.email, password: PASSWORD }],
      ["POST", "session/invited", { token: "x".repeat(43), name: "Eve", password: PASSWORD }],
      ["POST", "session/invited", body],
      ["POST", "account", body],
      ["POST", "account/password/reset", { token: "x".repeat(43), password: PASSWORD }],
      ["POST", "invitations", { email: body.email, name: "Eve" }],
    ] as const;
    const before = await query("select count(*)::int as n from actor");
    for (const [method, path, input] of tries) {
      const { status } = await stranger.call(method, path, input);
      expect([400, 401, 404], path).toContain(status);
    }
    expect((await query("select count(*)::int as n from actor")).rows).toEqual(before.rows);
    expect(stranger.cookie).toBe("");
  });

  it("lead from an email to a new member", async () => {
    const email = newAddress();
    const { invitation, token } = await invite(email.toUpperCase(), "  Mira \n Berg ");
    expect(invitation).toMatchObject({ email, name: "Mira Berg", sent: true });
    // Whoever invites does not get the link: it proves that somebody reads that mailbox.
    expect(JSON.stringify(invitation)).not.toContain(token);
    expect(mailbox.to(email)[0]?.subject).toBe("Host invites you to unite");

    const browser = new Browser();
    const opened = await browser.call("POST", "invitations/open", { token });
    expect(opened.body).toEqual({ email, name: "Mira Berg", invitedBy: "Host" });
    // Looking at it does not use it up.
    const joined = await browser.call("POST", "session/invited", {
      token,
      name: "Mira",
      password: PASSWORD,
    });
    expect(joined.body).toMatchObject({ name: "Mira", kind: "human", disabled: false });
    expect(browser.setCookie).toMatch(
      /^unite_session=\S+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000; Secure$/,
    );
    expect(JSON.stringify(joined.body)).not.toContain(browser.token);
    expect(await browser.check()).toBe(200);
    expect((await browser.call("GET", "account")).body).toEqual({
      account: {
        email,
        pendingEmail: null,
        emailAlerts: true,
        hasPassword: true,
        passkeys: [],
      },
    });
    expect((await signIn(` ${email.toUpperCase()} `)).status).toBe(200);

    // Used up, and gone from the list.
    expect((await browser.call("POST", "invitations/open", { token })).status).toBe(400);
    expect(
      (await browser.call("POST", "session/invited", { token, name: "M", password: PASSWORD }))
        .status,
    ).toBe(400);
    const list = (await host.call("GET", "invitations")).body as Invitation[];
    expect(list.some((each) => each.email === email)).toBe(false);
    // The others see them right away.
    const pulled = await host.call("GET", "sync/pull?cursor=0");
    expect(JSON.stringify(pulled.body.actors)).toContain("Mira");
    expect(JSON.stringify(pulled.body)).not.toContain(email);
  });

  it("stop working when they are old, withdrawn, sent again or replaced", async () => {
    const works = async (token: string) =>
      (await new Browser().call("POST", "invitations/open", { token })).status === 200;
    const joins = async (token: string) =>
      (
        await new Browser().call("POST", "session/invited", {
          token,
          name: "Mira",
          password: PASSWORD,
        })
      ).status;

    const old = await invite(newAddress());
    await query("update invitation set expires_at = now() where id = $1", [old.invitation.id]);
    expect(await works(old.token)).toBe(false);
    expect(await joins(old.token)).toBe(400);
    // It can be sent again, and then counts once more.
    mailbox.clear();
    const again = await host.call("POST", `invitations/${old.invitation.id}/send`);
    expect(again.body).toMatchObject({ sent: true, id: old.invitation.id });
    const renewed = await mailbox.link(old.invitation.email, "invitation");
    expect(await works(old.token)).toBe(false);
    expect(await works(renewed)).toBe(true);

    mailbox.clear();
    const replaced = await invite(old.invitation.email, "Mira B.");
    expect(replaced.invitation.id).toBe(old.invitation.id);
    expect(await works(renewed)).toBe(false);
    expect(await works(replaced.token)).toBe(true);

    expect((await host.call("DELETE", `invitations/${old.invitation.id}`)).status).toBe(204);
    expect(await works(replaced.token)).toBe(false);
    expect(await joins(replaced.token)).toBe(400);
    expect((await host.call("POST", `invitations/${old.invitation.id}/send`)).status).toBe(404);
  });

  it("let only one of several in who click at once", async () => {
    const email = newAddress();
    const { token } = await invite(email);
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        new Browser().call("POST", "session/invited", { token, name: "Mira", password: PASSWORD }),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 400, 400, 400]);
    const { rows } = await query("select count(*)::int as n from account where email = $1", [
      email,
    ]);
    expect(rows).toEqual([{ n: 1 }]);
  });

  it("are one per address, also if two people invite at once", async () => {
    const email = newAddress();
    const results = await Promise.all(
      ["A", "B", "C"].map((name) => host.call("POST", "invitations", { email, name })),
    );
    expect(results.map(({ status }) => status)).toEqual([201, 201, 201]);
    const list = (await host.call("GET", "invitations")).body as Invitation[];
    expect(list.filter((each) => each.email === email)).toHaveLength(1);
  });

  it("are refused for members, and for what is no address", async () => {
    const { email } = await join();
    const refused = await host.call("POST", "invitations", { email, name: "Again" });
    expect(refused.status).toBe(409);
    for (const bad of [
      "",
      "mira",
      "mira@",
      "@example.org",
      "a@example.org, b@example.org",
      "a@example.org\r\nBcc: b@example.org",
      "Mira <a@example.org>",
      `${"a".repeat(250)}@example.org`,
    ]) {
      const { status } = await host.call("POST", "invitations", { email: bad, name: "Mira" });
      expect(status, bad).toBe(400);
    }
    for (const name of ["", "  ", "\n", "x".repeat(101)]) {
      const input = { email: newAddress(), name };
      expect((await host.call("POST", "invitations", input)).status, name).toBe(400);
    }
  });

  it("stay when the email cannot be sent, so that it can be tried again", async () => {
    mailbox.refuse(true);
    const silent = vi.spyOn(console, "error").mockImplementation(() => {});
    const email = newAddress();
    const { body } = await host.call("POST", "invitations", { email, name: "Mira" });
    expect(body).toMatchObject({ email, sent: false });
    expect(body.link).toBeUndefined();
    silent.mockRestore();
    mailbox.refuse(false);
    const again = await host.call("POST", `invitations/${body.id}/send`);
    expect(again.body.sent).toBe(true);
    await mailbox.link(email, "invitation");
  });

  it("end when whoever sent them has to go", async () => {
    const { browser, id } = await join("Leaver");
    const email = newAddress();
    await browser.call("POST", "invitations", { email, name: "Friend" });
    const token = await mailbox.link(email, "invitation");
    await cli("disable", id);
    expect((await new Browser().call("POST", "invitations/open", { token })).status).toBe(400);
  });
});

describe("on the server", () => {
  it("invites the first person", async () => {
    const email = newAddress();
    const { output } = await cli("invite", email.toUpperCase(), "First", "Person");
    const browser = new Browser();
    const { body } = await browser.call("POST", "session/invited", {
      token: linkIn(output),
      name: "First Person",
      password: PASSWORD,
    });
    expect(body.name).toBe("First Person");
    expect((await cli("list")).output).toContain(`First Person  ${email}`);
    expect(await cli("invite", email, "Again")).toMatchObject({ failed: true });
  });

  it("gives an account to somebody from before, who stays the same person", async () => {
    const old = await workspace.addMember("human", "From before");
    const browser = new Browser();
    browser.cookie = `unite_session=${old.token}`;
    expect((await browser.call("GET", "account")).body).toEqual({ account: null });
    const change = { proof: { password: PASSWORD }, newPassword: NEW_PASSWORD };
    expect((await browser.call("POST", "account/password", change)).status).toBe(409);
    const email = newAddress();
    const token = linkIn((await cli("set-email", email, "From", "before")).output);
    // Only for them: the address in the invitation does not make a second person.
    expect(await browser.check()).toBe(200);
    const { body } = await new Browser().call("POST", "session/invited", {
      token,
      name: "From before",
      password: PASSWORD,
    });
    expect(body.id).toBe(old.actor.id);
    // The access token from before is no way around the password.
    expect(await browser.check()).toBe(401);
    expect((await signIn(email)).status).toBe(200);
  });

  it("helps when a mailbox or a password is lost", async () => {
    const { id, email } = await join("Unlucky");
    const next = newAddress();
    expect((await cli("set-email", next, id)).output).toContain(next);
    expect((await signIn(email)).status).toBe(401);
    expect((await signIn(next)).status).toBe(200);
    const token = linkIn((await cli("reset-password", id)).output);
    await new Browser().call("POST", "account/password/reset", { token, password: NEW_PASSWORD });
    expect((await signIn(next, NEW_PASSWORD)).status).toBe(200);
    const other = await join();
    expect(await cli("set-email", other.email, id)).toMatchObject({ failed: true });
  });

  it("explains what is wrong", async () => {
    const { id } = await join("Twin");
    await join("Twin");
    for (const args of [
      [],
      ["nonsense"],
      ["constructor"],
      ["invite", "no-address", "Name"],
      ["invite", "a@example.org"],
      ["disable"],
      ["disable", "Nobody at all"],
      ["disable", "Twin"],
      ["new-token", id],
      ["set-email", "a@example.org", "Nobody at all"],
    ]) {
      const { failed, output } = await cli(...args);
      expect(failed, args.join(" ")).toBe(true);
      expect(output).not.toContain("    at ");
    }
  });
});

describe("without a mail server", () => {
  it("hands links over in person, and never pretends to have sent something", async () => {
    const address = process.env.SMTP_URL;
    const { DATABASE_URL } = process.env;
    delete process.env.SMTP_URL;
    const bare = await startWorkspace();
    process.env.SMTP_URL = address;
    await on(bare, async () => {
      const { token } = await bare.addMember("human", "Host");
      const inviting = new Browser();
      inviting.cookie = `unite_session=${token}`;
      const email = newAddress();
      const { body } = await inviting.call("POST", "invitations", { email, name: "Mira" });
      expect(body.sent).toBe(false);
      const browser = new Browser();
      const joined = await browser.call("POST", "session/invited", {
        token: linkIn(body.link),
        name: "Mira",
        password: PASSWORD,
      });
      expect(joined.status).toBe(200);
      for (const [path, input] of [
        ["account/password/forgot", { email }],
        ["account/password", { proof: { password: PASSWORD }, newPassword: NEW_PASSWORD }],
        ["account/email", { proof: { password: PASSWORD }, email: newAddress() }],
      ] as const) {
        const { status, body: answer } = await browser.call("POST", path, input);
        expect(status, path).toBe(503);
        expect(answer.message).toContain("cannot send emails");
      }
    });
    await bare.stop();
    process.env.DATABASE_URL = DATABASE_URL;
  });

  it("sends nothing in the clear over the internet", () => {
    const { SMTP_URL } = process.env;
    const optionsFor = (url: string) => {
      process.env.SMTP_URL = url;
      const { transport } = new MailService() as unknown as {
        transport: { transporter: { options: { requireTLS?: boolean; secure?: boolean } } };
      };
      return transport.transporter.options;
    };
    expect(optionsFor("smtp://user:secret@mail.example.org:587")).toMatchObject({
      requireTLS: true,
    });
    expect(optionsFor("smtps://user:secret@mail.example.org")).toMatchObject({ secure: true });
    expect(optionsFor("smtp://mail:25").requireTLS).toBeUndefined();
    process.env.SMTP_URL = SMTP_URL;
  });
});

describe("who may do what", () => {
  const routes = [
    ["GET", "account"],
    ["PATCH", "account", { emailAlerts: false }],
    ["POST", "account/password", { proof: { password: PASSWORD }, newPassword: NEW_PASSWORD }],
    ["POST", "account/email", { proof: { password: PASSWORD }, email: "x@example.org" }],
    ["DELETE", "account/email"],
    ["GET", "account/sessions"],
    ["DELETE", "account/sessions"],
    ["DELETE", `account/sessions/${randomUUID()}`],
    ["GET", "invitations"],
    ["POST", "invitations", { email: "x@example.org", name: "X" }],
    ["POST", `invitations/${randomUUID()}/send`],
    ["DELETE", `invitations/${randomUUID()}`],
    ["GET", "push"],
    ["DELETE", "push"],
  ] as const;

  it("keeps strangers and agents away from accounts and invitations", async () => {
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
    const { email, browser } = await join();
    for (const site of ["cross-site", "same-site"]) {
      const headers = { "sec-fetch-site": site };
      const signIn = { email, password: PASSWORD };
      expect((await new Browser().call("POST", "session", signIn, headers)).status).toBe(403);
      expect((await browser.call("DELETE", "account/sessions", undefined, headers)).status).toBe(
        403,
      );
      const socket = new WebSocket(`${workspace.url.replace("http", "ws")}/api/live`, {
        headers: { ...headers, cookie: browser.cookie },
      });
      expect(await new Promise((done) => socket.on("close", done))).toBe(4401);
    }
  });

  it("refuses unknown fields and odd types", async () => {
    const { browser, email } = await join();
    const bad = [
      ["POST", "session", { email, password: PASSWORD, admin: true }],
      ["POST", "session", { email: [email], password: PASSWORD }],
      ["POST", "session", { email, password: { length: 12 } }],
      ["PATCH", "account", { email: "x@example.org" }],
      ["POST", "account/password/reset", { token: ["x"], password: NEW_PASSWORD }],
    ] as const;
    for (const [method, path, body] of bad) {
      expect((await browser.call(method, path, body)).status, path).toBe(400);
    }
  });

  it("lets people change their name", async () => {
    const { browser } = await join("Old name");
    expect((await browser.call("PATCH", "account", { name: " New  name " })).status).toBe(204);
    expect((await browser.call("GET", "session")).body.name).toBe("New name");
    expect((await browser.call("PATCH", "account", { name: " " })).status).toBe(400);
  });
});

it("treats every way to write an address the same", () => {
  expect(emailSchema.parse("  Mira.Berg@Example.ORG ")).toBe("mira.berg@example.org");
});
