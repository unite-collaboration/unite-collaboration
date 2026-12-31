import {
  createECDH,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  verify,
} from "node:crypto";
import { createServer, type Server } from "node:http";
import { createServer as createHttp2Server } from "node:http2";
import type { AddressInfo } from "node:net";
import { isNewsUnread, isUnread, type PushMessage } from "@unite/contracts";
import { decrypt } from "http_ece";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { AccountsService } from "../src/accounts/accounts.service.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { MailService } from "../src/mail/mail.service.js";
import { appleKey, appleServers } from "../src/push/apple-channel.js";
import { SyncService } from "../src/sync/sync.service.js";
import { startMailbox } from "./mailbox.js";
import { Device, eventually, type Member, startWorkspace } from "./workspace.js";

let mailbox: Awaited<ReturnType<typeof startMailbox>>;
let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let service: Server;
let origin: string;
let status = 201;
let received: { path: string; headers: Record<string, unknown>; body: Buffer }[] = [];
let anna: Member;
let ben: Member;
let a: Device;
let b: Device;

/** A browser that lets itself be reached. */
class Subscription {
  private readonly ecdh = createECDH("prime256v1");
  private readonly auth = randomBytes(16).toString("base64url");
  readonly path = `/send/${randomBytes(8).toString("hex")}`;
  private readonly key = this.ecdh.generateKeys("base64url");

  get device() {
    return {
      kind: "web",
      endpoint: origin + this.path,
      keys: { p256dh: this.key, auth: this.auth },
    };
  }

  get messages(): PushMessage[] {
    return received
      .filter(({ path }) => path === this.path)
      .map(({ body }) =>
        JSON.parse(
          decrypt(body, {
            version: "aes128gcm",
            privateKey: this.ecdh,
            authSecret: this.auth,
          }).toString(),
        ),
      );
  }
}

const call = (member: Pick<Member, "token">, method: string, path: string, body?: object) =>
  fetch(`${workspace.url}/api/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${member.token}`,
      ...(body && { "content-type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });

async function subscribe(member: Pick<Member, "token">) {
  const subscription = new Subscription();
  expect((await call(member, "PUT", "push", subscription.device)).status).toBe(204);
  return subscription;
}

const query = (text: string, values: unknown[] = []) => workspace.sql.query(text, values);
const wake = () => workspace.app.get(SyncService).announce();
/** Lets the hour pass after which an email follows. */
async function letTimePass() {
  await query("update alert set email_at = email_at - interval '61 minutes'");
  wake();
}
async function giveAccount({ actor }: Member, email: string) {
  await query("insert into account (actor_id, email) values ($1, $2)", [actor.id, email]);
}
async function assign(title: string) {
  const id = await a.client.create("task", { title, assigneeId: ben.actor.id });
  await eventually(() => expect(a.client.pendingCount).toBe(0));
  return id;
}
/** Stands in for Apple. */
const appleKeys = generateKeyPairSync("ec", {
  namedCurve: "P-256",
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
let appleAnswer = { status: 200, reason: "" };
let atApple: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
const apple = createHttp2Server((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    atApple.push({ headers: request.headers, body: JSON.parse(Buffer.concat(chunks).toString()) });
    response.writeHead(appleAnswer.status);
    response.end(appleAnswer.reason && JSON.stringify({ reason: appleAnswer.reason }));
  });
});
const phoneOf = (account: string, token = "ab".repeat(32)) => ({
  kind: "apple",
  token,
  environment: "development",
  account,
});
const quiet = () => new Promise((done) => setTimeout(done, 400));

beforeAll(async () => {
  mailbox = await startMailbox();
  service = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      received.push({
        path: request.url ?? "",
        headers: request.headers,
        body: Buffer.concat(chunks),
      });
      response.writeHead(status).end();
    });
  });
  await new Promise<void>((done) => service.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  process.env.PUSH_ORIGINS = origin;
  await new Promise<void>((done) => apple.listen(0, "127.0.0.1", done));
  appleServers.development = `http://127.0.0.1:${(apple.address() as AddressInfo).port}`;
  process.env.APPLE_PUSH_KEY = appleKeys.privateKey;
  process.env.APPLE_PUSH_KEY_ID = "KEY1234567";
  process.env.APPLE_TEAM_ID = "TEAM123456";
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  await giveAccount(ben, "ben@example.org");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, ben);
});

beforeEach(async () => {
  status = 201;
  await query("delete from push_device");
  await query("update alert set push_at = null, email_at = null");
  await query("update message_alert set push_at = null");
  received = [];
  atApple = [];
  appleAnswer = { status: 200, reason: "" };
  mailbox.clear();
  mailbox.refuse(false);
});

afterAll(async () => {
  a.crash();
  b.crash();
  await workspace.stop();
  await mailbox.stop();
  service.close();
  apple.close();
  for (const name of ["KEY", "KEY_ID"]) delete process.env[`APPLE_PUSH_${name}`];
  delete process.env.APPLE_TEAM_ID;
  delete process.env.PUSH_ORIGINS;
});

it("tells every device of a person at once, and nobody else", async () => {
  const phone = await subscribe(ben);
  const own = await subscribe(anna);
  await assign("Call the printer");
  await eventually(() =>
    expect(phone.messages).toEqual([
      {
        id: expect.any(String),
        title: "Anna assigned you",
        text: "Call the printer",
        badge: expect.any(Number),
        language: "en",
      },
    ]),
  );
  // It leads to the entry in the inbox.
  const [message] = phone.messages;
  await eventually(() =>
    expect(b.client.list("notification").map(({ id }) => id)).toContain(message?.id),
  );
  await quiet();
  expect(phone.messages).toHaveLength(1);
  expect(own.messages).toEqual([]);
  // The push service sees neither who nor what.
  expect(received[0]?.body.toString("latin1")).not.toContain("printer");
});

it("proves to the push service who it is", async () => {
  await subscribe(ben);
  await assign("Signed");
  await eventually(() => expect(received).toHaveLength(1));
  const { publicKey, on } = (await (await call(ben, "GET", "push")).json()) as {
    publicKey: string;
    on: boolean;
  };
  expect(on).toBe(true);
  const [, token = "", key] =
    String(received[0]?.headers.authorization).match(/^vapid t=(\S+), k=(\S+)$/) ?? [];
  expect(key).toBe(publicKey);
  const [header = "", claims = "", signature = ""] = token.split(".");
  expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toMatchObject({
    aud: origin,
    sub: "https://unite.example.org",
  });
  const point = Buffer.from(publicKey, "base64url");
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: point.subarray(1, 33).toString("base64url"),
    y: point.subarray(33).toString("base64url"),
  };
  const isRight = verify(
    "sha256",
    Buffer.from(`${header}.${claims}`),
    { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" },
    Buffer.from(signature, "base64url"),
  );
  expect(isRight).toBe(true);
});

it("follows with one email for everything that was not opened for an hour", async () => {
  await subscribe(ben);
  const [first, second] = [await assign("One"), await assign("Two"), await assign("Three")];
  await eventually(() => expect(received).toHaveLength(3));
  await eventually(() =>
    expect(b.client.list("notification").some(({ data }) => data.aboutId === first)).toBe(true),
  );
  wake();
  await quiet();
  expect(mailbox.mails).toEqual([]);

  const opened = b.client.list("notification").find(({ data }) => data.aboutId === first);
  await b.client.update("notification", opened?.id ?? "", { done: true });
  await eventually(() => expect(b.client.pendingCount).toBe(0));
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
  const [mail] = mailbox.mails;
  expect(mail?.to).toEqual(["ben@example.org"]);
  expect(mail?.subject).toBe("2 new entries in your inbox");
  expect(mail?.text).toContain("Anna assigned you: Two");
  expect(mail?.text).toContain("Anna assigned you: Three");
  expect(mail?.text).not.toContain("One");
  const open = b.client.list("notification").find(({ data }) => data.aboutId === second);
  expect(mail?.text).toContain(`https://unite.example.org/inbox/${open?.id}`);
  await letTimePass();
  await quiet();
  expect(mailbox.mails).toHaveLength(1);
});

it("knows what was read, and that more news makes it new again", async () => {
  const task = await assign("Read, not done");
  const entry = () => b.client.list("notification").find(({ data }) => data.aboutId === task);
  await eventually(() => expect(entry()).toBeDefined());
  const isNew = () => {
    const found = entry();
    return found && isNewsUnread(found);
  };
  const before = entry();
  expect(isNew()).toBe(true);
  await b.client.update("notification", before?.id ?? "", { readAt: before?.updatedAt ?? null });
  await eventually(() => expect(b.client.pendingCount).toBe(0));
  await eventually(() => expect(entry()?.data.readAt).toBe(before?.updatedAt));
  // Reading is no news. It would be on top otherwise, as if something had happened.
  expect(entry()).toMatchObject({ updatedAt: before?.updatedAt, data: { done: false } });
  expect(isNew()).toBe(false);
  await letTimePass();
  await quiet();
  expect(mailbox.mails).toEqual([]);

  // The same entry is used again, as long as it is not done.
  await a.client.update("task", task, { assigneeId: null });
  await a.client.update("task", task, { assigneeId: ben.actor.id });
  await eventually(() => expect(entry()?.updatedAt).not.toBe(before?.updatedAt));
  expect(entry()?.id).toBe(before?.id);
  expect(isNew()).toBe(true);
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
});

it("sends no email to somebody who was added and has never been here", async () => {
  const accounts = workspace.app.get(AccountsService);
  const { id } = await accounts.invite("later@example.org", "Later");
  await a.client.create("task", { title: "For later", assigneeId: id });
  await assign("For now");
  await eventually(async () => {
    const { rows } = await query("select from notification where recipient_id = $1", [id]);
    expect(rows).toHaveLength(1);
  });
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
  await letTimePass();
  await quiet();
  expect(mailbox.mails.map(({ to }) => to)).toEqual([["ben@example.org"]]);
});

it("does not wait longer for the email because there is more news, and says it once", async () => {
  const phone = await subscribe(ben);
  const targetId = await a.client.create("task", { title: "Busy", assigneeId: ben.actor.id });
  await a.client.create("comment", { targetId, body: "First thought" });
  await eventually(() => expect(phone.messages).toHaveLength(2));
  const deadline = async () =>
    (await query("select min(email_at)::text as at from alert")).rows[0].at as string;
  const before = await deadline();
  await a.client.create("comment", { targetId, body: "Second thought" });
  await eventually(() => expect(phone.messages).toHaveLength(3));
  expect(await deadline()).toBe(before);
  // The same entry in the inbox, so the newer message replaces the older one.
  const [, one, two] = phone.messages;
  expect(two?.id).toBe(one?.id);
  expect(two?.text).toBe("Busy: Second thought");
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
  // What was written stays out of emails.
  expect(mailbox.mails[0]?.text).not.toContain("thought");
});

it("sends the email also to those without any device, unless they do not want it", async () => {
  await assign("By email");
  await eventually(async () => {
    const { rows } = await query("select from alert where push_at is not null");
    expect(rows).toHaveLength(0);
  });
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
  expect(mailbox.mails[0]?.subject).toBe("Anna assigned you: By email");

  expect((await call(ben, "PATCH", "account", { emailAlerts: false })).status).toBe(204);
  await assign("Not by email");
  await letTimePass();
  await eventually(async () => {
    const { rows } = await query("select from alert where email_at is not null");
    expect(rows).toHaveLength(0);
  });
  expect(mailbox.mails).toHaveLength(1);
  await call(ben, "PATCH", "account", { emailAlerts: true });
});

it("speaks the language of whoever gets it", async () => {
  expect((await call(ben, "PATCH", "account", { language: "de" })).status).toBe(204);
  const phone = await subscribe(ben);
  await assign("Plakat");
  await eventually(() => expect(phone.messages).toHaveLength(1));
  expect(phone.messages[0]).toMatchObject({ title: "Anna hat dir etwas zugewiesen" });
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
  expect(mailbox.mails[0]?.subject).toBe("Anna hat dir etwas zugewiesen: Plakat");
  await call(ben, "PATCH", "account", { language: "en" });
});

it("tries again when the push service or the mail server is away", async () => {
  const phone = await subscribe(ben);
  status = 503;
  await assign("Later");
  await eventually(() => expect(received).toHaveLength(1));
  await quiet();
  expect(received).toHaveLength(1);
  status = 201;
  await query("update alert set push_at = now() where push_at is not null");
  wake();
  await eventually(() => expect(phone.messages).toHaveLength(2));
  await eventually(async () => {
    const { rows } = await query("select from alert where push_at is not null");
    expect(rows).toHaveLength(0);
  });

  const silent = vi.spyOn(console, "error").mockImplementation(() => {});
  mailbox.refuse(true);
  await letTimePass();
  await eventually(() => expect(silent).toHaveBeenCalled());
  mailbox.refuse(false);
  silent.mockRestore();
  await quiet();
  await letTimePass();
  await eventually(() => expect(mailbox.mails).toHaveLength(1));
});

it("does not repeat a message for a device that has it already", async () => {
  const phone = await subscribe(ben);
  await assign("Once");
  await eventually(() => expect(phone.messages).toHaveLength(1));
  await quiet();
  await query("update alert set push_at = now() where notification_id = $1", [
    phone.messages[0]?.id,
  ]);
  wake();
  await quiet();
  expect(phone.messages).toHaveLength(1);
});

it("forgets devices that are gone, and those of sessions that ended", async () => {
  const devices = async () => (await query("select from push_device")).rows.length;
  await subscribe(ben);
  status = 410;
  await assign("Nobody there");
  await eventually(async () => expect(await devices()).toBe(0));

  const second = await workspace.addMember("human", "Second");
  await subscribe(second);
  expect(await devices()).toBe(1);
  await call(second, "DELETE", "session");
  expect(await devices()).toBe(0);

  // A session that is too old is still there, but gets nothing any more.
  status = 201;
  received = [];
  const third = await workspace.addMember("human", "Third");
  await subscribe(third);
  await query("update session set last_used_at = now() - interval '91 days' where actor_id = $1", [
    third.actor.id,
  ]);
  await a.client.create("task", { title: "Too late", assigneeId: third.actor.id });
  await eventually(() => expect(a.client.pendingCount).toBe(0));
  await quiet();
  expect(received).toEqual([]);
});

it("belongs to whoever is signed in on the device now", async () => {
  const subscription = await subscribe(anna);
  expect((await call(ben, "PUT", "push", subscription.device)).status).toBe(204);
  expect(await (await call(anna, "GET", "push")).json()).toMatchObject({ on: false });
  await assign("For Ben");
  await eventually(() => expect(subscription.messages).toHaveLength(1));
  expect((await call(ben, "DELETE", "push")).status).toBe(204);
  await assign("Turned off");
  await quiet();
  expect(subscription.messages).toHaveLength(1);
});

it("only sends to known push services", async () => {
  const { device } = new Subscription();
  for (const endpoint of [
    "http://127.0.0.1:5432/",
    "https://example.org/push",
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://fcm.googleapis.com.example.org/x",
    "https://user:pass@fcm.googleapis.com/x",
    "file:///etc/passwd",
    "x",
  ]) {
    expect((await call(ben, "PUT", "push", { ...device, endpoint })).status, endpoint).toBe(400);
  }
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://web.push.apple.com/x",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ]) {
    expect((await call(ben, "PUT", "push", { ...device, endpoint })).status, endpoint).toBe(204);
  }
  const { token } = await workspace.app.get(ActorsService).createAgent("Claude", ben.actor.id);
  expect((await call({ token }, "PUT", "push", device)).status).toBe(403);
});

it("says nothing about a conversation to somebody who has left it", async () => {
  const phone = await subscribe(ben);
  const conversationId = await a.client.create("conversation", { name: "Surprise party" });
  const participantId = await a.client.create("participant", {
    conversationId,
    actorId: ben.actor.id,
  });
  const mention = (body: string) =>
    a.client.create("message", {
      conversationId,
      body,
      mentions: [{ actorId: ben.actor.id, name: "Ben" }],
    });
  await mention("@Ben look at this");
  await eventually(() => expect(phone.messages).toHaveLength(1));
  expect(phone.messages[0]?.text).toBe("a conversation: @Ben look at this");
  await a.client.delete("participant", participantId);
  await eventually(() => expect(a.client.pendingCount).toBe(0));
  await letTimePass();
  await quiet();
  expect(mailbox.mails).toEqual([]);
});

/** Between Anna and Ben, or in a group with a name. */
async function talkTo(name = "") {
  const conversationId = await a.client.create("conversation", { name });
  await a.client.create("participant", { conversationId, actorId: ben.actor.id });
  const own = () =>
    b.client
      .list("participant")
      .find(({ data }) => data.conversationId === conversationId && data.actorId === ben.actor.id);
  await eventually(() => expect(own()).toBeDefined());
  const say = (body: string, mentions: { actorId: string; name: string }[] = []) =>
    a.client.create("message", { conversationId, body, mentions });
  return { conversationId, own, say };
}

it("tells of every message, once for several in a row, and never by email or in the inbox", async () => {
  const [phone, sender] = [await subscribe(ben), await subscribe(anna)];
  const { own, say } = await talkTo();
  await say("Are you there?");
  await say("Look at [the plan](unite:task/00000000-0000-4000-8000-000000000001)");
  await eventually(() => expect(phone.messages).toHaveLength(1));
  expect(phone.messages[0]).toMatchObject({
    id: own()?.id,
    title: "Anna wrote to you",
    text: "Look at the plan",
  });
  const news = b.client.list("notification").map(({ data }) => data.aboutId);
  expect(news).not.toContain(own()?.data.conversationId);
  const { badge = 0 } = phone.messages[0] ?? {};
  await say("Hello?");
  await eventually(() => expect(phone.messages).toHaveLength(2));
  expect(phone.messages[1]).toMatchObject({ id: own()?.id, text: "Hello?", badge: badge + 1 });
  await letTimePass();
  await quiet();
  expect(mailbox.mails).toEqual([]);
  expect(sender.messages).toEqual([]);
});

it("does not tell of a message that was read, deleted or left meanwhile", async () => {
  const phone = await subscribe(ben);
  const wasSent = async (participantId = "") => {
    const { rows } = await query(
      "select from message_alert where participant_id = $1 and push_at is null",
      [participantId],
    );
    expect(rows).toHaveLength(1);
  };
  const read = await talkTo();
  const seen = await read.say("Seen at once");
  await eventually(() => expect(b.client.get(seen)).toBeDefined());
  await b.client.update("participant", read.own()?.id ?? "", {
    readAt: b.client.get(seen)?.createdAt ?? null,
  });
  await eventually(() => wasSent(read.own()?.id));

  const deleted = await talkTo();
  await a.client.delete("message", await deleted.say("A mistake"));
  await eventually(() => wasSent(deleted.own()?.id));

  const left = await talkTo();
  const participantId = left.own()?.id ?? "";
  await left.say("Come back");
  await eventually(() => expect(a.client.pendingCount).toBe(0));
  await b.client.delete("participant", participantId);
  await eventually(() => wasSent(participantId));
  expect(phone.messages).toEqual([]);
});

it("tells whoever is named in a message once, and Apple not what the group is called", async () => {
  const phone = await subscribe(ben);
  const { own, say } = await talkTo("Surprise");
  await say("@Ben look", [{ actorId: ben.actor.id, name: "Ben" }]);
  await eventually(() => expect(phone.messages).toHaveLength(1));
  expect(phone.messages[0]?.title).toBe("Anna mentioned you");
  await say("The cake is here");
  await eventually(() => expect(phone.messages).toHaveLength(2));
  expect(phone.messages[1]).toMatchObject({
    title: "Anna wrote to a group",
    text: "Surprise: The cake is here",
  });
  await call(ben, "PUT", "push", phoneOf(randomUUID()));
  await say("Hurry");
  await eventually(() => expect(atApple).toHaveLength(1));
  expect(atApple[0]?.body).toMatchObject({ id: own()?.id });
  expect(JSON.stringify(atApple[0])).not.toMatch(/Surprise|Hurry/);
});

it("tries again to tell of a message, and stops when it is read", async () => {
  const phone = await subscribe(ben);
  const { own, say } = await talkTo();
  status = 503;
  await say("Once more");
  await eventually(() => expect(received).toHaveLength(1));
  await quiet();
  status = 201;
  await query("update message_alert set push_at = now() where push_at is not null");
  wake();
  await eventually(() => expect(phone.messages).toHaveLength(2));
  await quiet();
  const { rows } = await query("select from message_alert where push_at is not null");
  expect(rows).toHaveLength(0);
  expect((await call(ben, "POST", `inbox/${own()?.id}/done`)).status).toBe(204);
});

it("lets people answer a message from the notification, and nobody else", async () => {
  const { conversationId, own, say } = await talkTo();
  const said = await say("Coffee?");
  await eventually(() => expect(b.client.get(said)).toBeDefined());
  const id = own()?.id;
  expect((await call(anna, "POST", `inbox/${id}/reply`, { text: "Not mine" })).status).toBe(404);
  expect((await call(ben, "POST", `inbox/${id}/reply`, { text: "Yes!" })).status).toBe(204);
  await eventually(() => {
    const all = a.client
      .list("message")
      .filter(({ data }) => data.conversationId === conversationId);
    expect(all.map(({ createdBy, data }) => [createdBy, data.body])).toContainEqual([
      ben.actor.id,
      "Yes!",
    ]);
  });
  const asked = b.client.get(said)?.createdAt ?? "";
  await eventually(() => expect((own()?.data.readAt ?? "") >= asked).toBe(true));
});

it("keeps what still has to be sent over a restart, and never sends what is old", async () => {
  await assign("Before the restart");
  await eventually(() => expect(a.client.pendingCount).toBe(0));
  await query(
    "update entity set updated_at = now() - interval '4 days', created_at = now() - interval '4 days' where type = 'notification'",
  );
  await letTimePass();
  await eventually(async () => {
    const { rows } = await query("select from alert where email_at is not null");
    expect(rows).toHaveLength(0);
  });
  expect(mailbox.mails).toEqual([]);
});

it("sends no emails in the clear over the internet", () => {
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

it("lets people deal with something from the notification, and nobody else", async () => {
  const phone = await subscribe(ben);
  const task = await assign("From the lock screen");
  await eventually(() => expect(phone.messages).toHaveLength(1));
  const [{ id, badge } = { id: "", badge: 0 }] = phone.messages;
  const entry = () => b.client.list("notification").find((each) => each.id === id);
  await eventually(() => expect(entry()).toBeDefined());
  // The same as `useBadge` in the app.
  const unread = () =>
    b.client
      .list("participant")
      .filter(({ data }) => data.actorId === ben.actor.id)
      .flatMap((own) =>
        b.client
          .list("message")
          .filter(({ data }) => data.conversationId === own.data.conversationId)
          .filter((message) => isUnread(message, own.data)),
      ).length;
  const open = () =>
    b.client.list("notification").filter(({ data }) => !data.done).length + unread();
  expect(badge).toBe(open());

  expect((await call(anna, "POST", `inbox/${id}/done`)).status).toBe(404);
  expect((await call(ben, "POST", `inbox/${randomUUID()}/done`)).status).toBe(404);
  expect((await call(ben, "POST", `inbox/${id}/reply`, { text: "  " })).status).toBe(400);
  expect((await call(ben, "POST", `inbox/${id}/reply`, { text: "On it" })).status).toBe(204);
  await eventually(() => expect(entry()?.data.done).toBe(true));
  await eventually(() => {
    const [comment] = a.client.list("comment").filter(({ data }) => data.targetId === task);
    expect(comment).toMatchObject({ createdBy: ben.actor.id, data: { body: "On it" } });
  });

  await assign("Another one");
  await eventually(() => expect(phone.messages).toHaveLength(2));
  const next = phone.messages[1]?.id;
  expect(phone.messages[1]?.badge).toBe(badge);
  expect((await call(ben, "POST", `inbox/${next}/done`)).status).toBe(204);
  await eventually(() =>
    expect(b.client.list("notification").find((each) => each.id === next)?.data.done).toBe(true),
  );
});

it("reaches the app through Apple, which learns who did something, but not what it is about", async () => {
  const [first, second] = [randomUUID(), randomUUID()];
  expect(await (await call(ben, "GET", "push")).json()).toMatchObject({ apple: true, on: false });
  expect((await call(ben, "PUT", "push", phoneOf(first))).status).toBe(204);
  // Somebody else on the same phone.
  expect((await call(anna, "PUT", "push", phoneOf(second))).status).toBe(204);
  expect(await (await call(ben, "GET", "push")).json()).toMatchObject({ on: true });
  await assign("Secret plan");
  await eventually(() => expect(atApple).toHaveLength(1));
  const [{ headers, body } = { headers: {}, body: {} }] = atApple;
  expect(body).toEqual({
    aps: {
      alert: { title: "Anna assigned you" },
      badge: expect.any(Number),
      category: "news",
      sound: "default",
      "thread-id": first,
    },
    id: expect.any(String),
    account: first,
  });
  expect(headers).toMatchObject({
    ":path": `/3/device/${"ab".repeat(32)}`,
    "apns-topic": "com.unite-collaboration.app",
    "apns-push-type": "alert",
    "apns-collapse-id": body.id,
  });
  const [head = "", claims = "", signature = ""] = String(headers.authorization)
    .replace("bearer ", "")
    .split(".");
  const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
  expect(read(head)).toEqual({ alg: "ES256", kid: "KEY1234567" });
  expect(read(claims)).toEqual({ iss: "TEAM123456", iat: expect.any(Number) });
  const key = { key: createPublicKey(appleKeys.publicKey), dsaEncoding: "ieee-p1363" } as const;
  const isRight = verify(
    "sha256",
    Buffer.from(`${head}.${claims}`),
    key,
    Buffer.from(signature, "base64url"),
  );
  expect(isRight).toBe(true);
});

it("forgets an app that is gone, and tries again when Apple is away", async () => {
  const count = async () => (await query("select from push_device")).rowCount;
  const silent = vi.spyOn(console, "error").mockImplementation(() => {});
  await call(ben, "PUT", "push", phoneOf(randomUUID()));
  appleAnswer = { status: 503, reason: "Shutdown" };
  await assign("Later");
  await eventually(() => expect(atApple).toHaveLength(1));
  await quiet();
  expect(await count()).toBe(1);
  appleAnswer = { status: 200, reason: "" };
  await query("update alert set push_at = now() where push_at is not null");
  wake();
  await eventually(() => expect(atApple).toHaveLength(2));
  for (const answer of [
    { status: 410, reason: "Unregistered" },
    { status: 400, reason: "BadDeviceToken" },
  ]) {
    await call(ben, "PUT", "push", phoneOf(randomUUID()));
    appleAnswer = answer;
    await assign("Gone");
    await eventually(async () => expect(await count()).toBe(0));
  }
  silent.mockRestore();
});

it("takes no wrong tokens, and no half of a key", async () => {
  for (const wrong of [{ token: "../../x" }, { account: "x" }, { environment: "other" }]) {
    const answer = await call(ben, "PUT", "push", { ...phoneOf(randomUUID()), ...wrong });
    expect(answer.status).toBe(400);
  }
  vi.stubEnv("APPLE_TEAM_ID", "");
  expect(appleKey).toThrow("belong together");
  vi.stubEnv("APPLE_TEAM_ID", "TEAM123456");
  vi.stubEnv("APPLE_PUSH_KEY", "nonsense");
  expect(appleKey).toThrow(".p8");
  vi.stubEnv("APPLE_PUSH_KEY", appleKeys.privateKey.replaceAll("\n", "\\n"));
  expect(appleKey()).toBeDefined();
  vi.unstubAllEnvs();
});
