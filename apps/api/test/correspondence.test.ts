import { randomUUID } from "node:crypto";
import { type Account, type Correspondence } from "@unite/contracts";
import { describe, expect, it } from "vitest";
import { addressesIn } from "../src/correspondence/google-data.js";
import { Browser, cli, google, join, newUser, query } from "./accounts.js";
import type { GoogleMail } from "./google.js";

type Person = Awaited<ReturnType<typeof join>>;

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
let count = 0;
const customerAddress = () => `anna${++count}@customer.example`;

async function create({ browser }: Person, type: "contact" | "company", data: object) {
  const id = randomUUID();
  const mutation = { id: randomUUID(), op: "create", type, entityId: id, data };
  const { body } = await browser.call("POST", "sync/push", { mutations: [mutation] });
  expect(body.results[0].status).toBe("applied");
  return id;
}

async function look({ browser }: Person, id: string) {
  const { status, body } = await browser.call("GET", `correspondence/${id}`);
  expect(status).toBe(200);
  return body as Correspondence;
}

const share = ({ browser }: Person, sharesCorrespondence = true) =>
  browser.call("PATCH", "account", { sharesCorrespondence });
const subjects = ({ mails }: Correspondence) => mails.map(({ subject }) => subject);
const titles = ({ events }: Correspondence) => events.map(({ title }) => title);

const mail = (from: string, to: string, more: Partial<GoogleMail> = {}): GoogleMail => ({
  id: randomUUID(),
  from,
  to,
  subject: "The offer",
  at: at(-1),
  ...more,
});
const event = (summary: string, hours: number, emails: string[], more: object = {}) => ({
  id: randomUUID(),
  summary,
  start: { dateTime: at(hours) },
  end: { dateTime: at(hours + 1) },
  attendees: emails.map((email) => ({ email })),
  ...more,
});

describe("what somebody sees of their own", () => {
  it("is what was written and arranged with a contact", async () => {
    const mira = await join();
    const anna = customerAddress();
    google.fill(mira.user, {
      mails: [
        mail(`"Berg, Anna" <${anna.toUpperCase()}>`, mira.email, {
          id: "m1",
          threadId: "t1",
          subject: "Question",
          snippet: "Do you &amp; Jonas have&#39;t time? \u200b\u034f",
          at: at(-2),
        }),
        mail(mira.email, `Ben <ben@customer.example>, ${anna}`, { subject: "Answer" }),
      ],
      events: [
        event("Kick-off", 30, [mira.email, anna]),
        event("Call", -30, [anna]),
        event("Fair", 60, [anna], { start: { date: "2999-01-01" }, end: { date: "2999-01-02" } }),
      ],
    });
    const id = await create(mira, "contact", { name: "Anna Berg", email: ` ${anna} ` });
    const found = await look(mira, id);
    expect(found).toMatchObject({ isOn: true, isComplete: true });
    expect(found.mails).toMatchObject([
      { subject: "Answer", isFromCustomer: false, address: anna, actorId: mira.id },
      { subject: "Question", isFromCustomer: true, preview: "Do you & Jonas have't time?" },
    ]);
    expect(found.mails[1]?.href).toBe(
      `https://mail.google.com/mail/?authuser=${encodeURIComponent(mira.email)}#all/t1`,
    );
    expect(found.events).toMatchObject([
      { title: "Kick-off", isOver: false, isAllDay: false, actorIds: [mira.id] },
      { title: "Fair", isOver: false, isAllDay: true, startsAt: "2999-01-01" },
      { title: "Call", isOver: true },
    ]);
  });

  it("is nothing about anybody else, whatever Google finds", async () => {
    const mira = await join();
    const anna = customerAddress();
    google.fill(mira.user, {
      mails: [
        mail(`x${anna}`, mira.email),
        mail(mira.email, "other@elsewhere.example"),
        mail(`"${anna}, really" <somebody@elsewhere.example>`, mira.email),
      ],
      events: [event("Doctor", 5, []), event("Other", 5, [`x${anna}`])],
    });
    const found = await look(mira, await create(mira, "contact", { name: "Anna", email: anna }));
    expect(found).toEqual({
      isOn: true,
      isShared: false,
      isComplete: true,
      mails: [],
      events: [],
    });
  });

  it("shows one for each conversation, and a cancelled appointment never", async () => {
    const mira = await join();
    const anna = customerAddress();
    google.fill(mira.user, {
      mails: [1, 2, 3].map((hours) =>
        mail(anna, mira.email, { threadId: "same", subject: `Mail ${hours}`, at: at(-hours) }),
      ),
      events: [event("Off", 4, [anna], { status: "cancelled" })],
    });
    const found = await look(mira, await create(mira, "contact", { name: "Anna", email: anna }));
    expect(subjects(found)).toEqual(["Mail 1"]);
    expect(found.events).toEqual([]);
  });

  it("brings together everybody at a company", async () => {
    const mira = await join();
    const [anna, office] = [customerAddress(), customerAddress()];
    const companyId = await create(mira, "company", { name: "Customer", email: office });
    await create(mira, "contact", { name: "Anna", email: anna, companyId });
    await create(mira, "contact", { name: "Without", companyId });
    google.fill(mira.user, {
      mails: [
        mail(anna, mira.email, { subject: "From Anna" }),
        mail(office, mira.email, { at: at(-9) }),
      ],
    });
    expect(subjects(await look(mira, companyId))).toEqual(["From Anna", "The offer"]);
  });
});

describe("what others see", () => {
  it("is nothing until somebody shares it, and nothing again afterwards", async () => {
    const [mira, jonas] = [await join(), await join()];
    const anna = customerAddress();
    google.fill(mira.user, {
      mails: [mail(anna, mira.email)],
      events: [event("Kick-off", 3, [anna])],
    });
    const id = await create(mira, "contact", { name: "Anna", email: anna });
    const isMiras = (found: Correspondence) =>
      found.mails.some(({ actorId }) => actorId === mira.id);
    expect(isMiras(await look(jonas, id))).toBe(false);
    await share(mira);
    const found = await look(jonas, id);
    expect(found.mails).toMatchObject([{ actorId: mira.id, subject: "The offer", href: null }]);
    expect(found.events).toMatchObject([{ actorIds: [mira.id], href: null }]);
    await share(mira, false);
    expect(await look(jonas, id)).toMatchObject({ mails: [], events: [] });
    expect(subjects(await look(mira, id))).toEqual(["The offer"]);
  });

  it("leaves out appointments that are private", async () => {
    const [mira, jonas] = [await join(), await join()];
    const anna = customerAddress();
    google.fill(mira.user, {
      events: ["private", "confidential", "default"].map((visibility, index) =>
        event(visibility, index + 1, [anna], { visibility }),
      ),
    });
    await share(mira);
    const id = await create(mira, "contact", { name: "Anna", email: anna });
    expect(titles(await look(jonas, id))).toEqual(["default"]);
    expect(titles(await look(mira, id))).toEqual(["private", "confidential", "default"]);
    await share(mira, false);
  });

  it("asks Google for nothing with the label private", async () => {
    const mira = await join();
    const anna = customerAddress();
    await look(mira, await create(mira, "contact", { name: "Anna", email: anna }));
    const search = google.searches.findLast(
      ({ sub, url }) => sub === mira.user.sub && url.searchParams.has("q"),
    );
    expect(search?.url.searchParams.get("q")).toBe(
      `{from:${anna} to:${anna} cc:${anna}} -in:drafts -in:chats -label:private -label:privat`,
    );
  });

  it("is never what is between members, whoever makes a contact of them", async () => {
    const [mira, jonas] = [await join(), await join()];
    const guest = await join({ email: `guest${count}@example.org` });
    // An invited person, whose address no longer belongs to those who can join.
    await query("update account set email = 'former@elsewhere.example' where actor_id = $1", [
      guest.id,
    ]);
    await share(mira);
    google.fill(mira.user, {
      mails: [mail(jonas.email, mira.email), mail("former@elsewhere.example", mira.email)],
    });
    const before = google.searches.length;
    for (const email of [mira.email, "somebody@example.org", "former@elsewhere.example"]) {
      const id = await create(jonas, "contact", { name: "Spy", email });
      expect(await look(jonas, id)).toMatchObject({ isOn: false, mails: [], events: [] });
    }
    expect(google.searches.length).toBe(before);
    await share(mira, false);
  });

  it("shows only once what several of us have", async () => {
    const [mira, jonas] = [await join(), await join()];
    const anna = customerAddress();
    const same = { messageId: "<1@customer.example>" };
    const start = { iCalUID: "one", start: { dateTime: at(5) } };
    for (const each of [mira, jonas]) {
      await share(each);
      google.fill(each.user, {
        mails: [mail(anna, `${mira.email}, ${jonas.email}`, same)],
        events: [event("Kick-off", 5, [anna], start)],
      });
    }
    const id = await create(mira, "contact", { name: "Anna", email: anna });
    for (const each of [mira, jonas]) {
      const { mails, events } = await look(each, id);
      expect(mails).toMatchObject([{ actorId: each.id, href: expect.stringContaining("https") }]);
      expect(events).toHaveLength(1);
      expect(events[0]?.actorIds.toSorted()).toEqual([mira.id, jonas.id].toSorted());
      expect(events[0]?.actorIds[0]).toBe(each.id);
    }
    await share(mira, false);
    await share(jonas, false);
  });
});

describe("access", () => {
  it("ends when somebody is disabled, and starts closed again", async () => {
    const [mira, jonas] = [await join(), await join()];
    const anna = customerAddress();
    google.fill(mira.user, { mails: [mail(anna, mira.email)] });
    await share(mira);
    const id = await create(jonas, "contact", { name: "Anna", email: anna });
    expect((await look(jonas, id)).mails).toHaveLength(1);
    await cli("disable", mira.id);
    expect((await look(jonas, id)).mails).toEqual([]);
    const { rows } = await query(
      "select shares_correspondence as s from account where actor_id = $1",
      [mira.id],
    );
    expect(rows[0].s).toBe(false);
  });

  it("is forgotten when somebody took it back at Google", async () => {
    const mira = await join();
    google.takeBack(mira.user);
    const id = await create(mira, "contact", { name: "Anna", email: customerAddress() });
    expect(await look(mira, id)).toMatchObject({ mails: [], events: [] });
    const { account } = (await mira.browser.call("GET", "account")).body as { account: Account };
    expect(account.permissions).toEqual([]);
    expect(await look(mira, id)).toMatchObject({ isOn: false });
  });

  it("is not used beyond what somebody allowed", async () => {
    const user = newUser();
    const browser = new Browser();
    await browser.signIn(user, { without: ["gmail.readonly"] });
    const { body } = await browser.call("GET", "session");
    const mira = { user, browser, id: body.id as string, email: user.email };
    const anna = customerAddress();
    google.fill(user, { mails: [mail(anna, user.email)], events: [event("Call", 2, [anna])] });
    const found = await look(mira, await create(mira, "contact", { name: "Anna", email: anna }));
    expect(found.mails).toEqual([]);
    expect(titles(found)).toEqual(["Call"]);
    const paths = google.searches
      .filter(({ sub }) => sub === user.sub)
      .map(({ url }) => url.pathname);
    expect(paths).toEqual(["/calendar/v3/calendars/primary/events"]);
  });

  it("says so if Google does not answer for somebody, and asks again the next time", async () => {
    const [mira, jonas] = [await join(), await join()];
    const anna = customerAddress();
    await share(mira);
    google.fill(mira.user, { mails: [mail(anna, mira.email, { subject: "Mira's" })] });
    google.fill(jonas.user, { mails: [mail(anna, jonas.email, { subject: "Jonas'" })] });
    const id = await create(mira, "contact", { name: "Anna", email: anna });
    google.failFor(mira.user, true);
    const found = await look(jonas, id);
    expect(found.isComplete).toBe(false);
    expect(subjects(found)).toEqual(["Jonas'"]);
    google.failFor(mira.user, false);
    expect(await look(jonas, id)).toMatchObject({ isComplete: true, mails: [{}, {}] });
    await share(mira, false);
  });

  it("asks Google once if somebody looks twice", async () => {
    const mira = await join();
    const id = await create(mira, "contact", { name: "Anna", email: customerAddress() });
    await look(mira, id);
    const before = google.searches.length;
    await look(mira, id);
    expect(google.searches.length).toBe(before);
  });

  it("needs a real address and a record that is there", async () => {
    const mira = await join();
    for (const email of ["", "none", "a@b.example} in:anywhere {from:x@y.example"]) {
      const id = await create(mira, "contact", { name: "Anna", email });
      expect(await look(mira, id)).toMatchObject({ isOn: false, mails: [] });
    }
    expect((await mira.browser.call("GET", `correspondence/${randomUUID()}`)).status).toBe(404);
    const id = await create(mira, "contact", { name: "Anna", email: customerAddress() });
    await mira.browser.call("POST", "sync/push", {
      mutations: [{ id: randomUUID(), op: "delete", type: "contact", entityId: id }],
    });
    expect((await mira.browser.call("GET", `correspondence/${id}`)).status).toBe(404);
  });
});

it("finds the addresses in a header", () => {
  expect(addressesIn('"Berg, \\"A\\" <x@y.example>" <Anna@example.org>, ben@example.org')).toEqual([
    "anna@example.org",
    "ben@example.org",
  ]);
  expect(addressesIn("")).toEqual([]);
});
