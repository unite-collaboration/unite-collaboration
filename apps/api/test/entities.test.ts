import { randomUUID } from "node:crypto";
import {
  allRelations,
  type CreateData,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  outlineOf,
  type PullResponse,
  SETTINGS_ID,
} from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { SyncService } from "../src/sync/sync.service.js";
import { publishForAll } from "./template-files.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let a: Device;
let b: Device;
let releases: Awaited<ReturnType<typeof publishForAll>>;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  // Only whoever has one can start an automation.
  await workspace.addClaude(anna);
  releases = await publishForAll(workspace, anna.actor);
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, ben);
});

afterAll(async () => {
  a.crash();
  b.crash();
  await workspace.stop();
});

const settle = (...devices: Device[]) => haveSettled(workspace, devices.length ? devices : [a, b]);

/** What must be true in the database at any time. */
async function checkIntegrity() {
  for (const { type, field, kind, to } of allRelations) {
    const column = field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    const { rows } = await workspace.sql.query(
      `
      select part.id from "${type}" t
      join entity part on part.id = t.id join entity whole on whole.id = t.${column}
      where whole.type::text <> all($1)
        or ($2 and part.deleted_at is null and whole.deleted_at is not null)`,
      [to, kind === "part"],
    );
    expect(rows, `${type}.${field}`).toEqual([]);
  }
  // What hangs on something private is just as private.
  for (const { type, field } of allRelations.filter(({ kind }) => kind !== "link")) {
    if (type === "notification") continue;
    const column = field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    const { rows } = await workspace.sql.query(
      `select part.id from "${type}" t join entity part on part.id = t.id
        join entity whole on whole.id = t.${column} where part.audience is distinct from whole.audience`,
    );
    expect(rows, `${type}.${field}`).toEqual([]);
  }
  const { rows } = await workspace.sql.query(`
    select id from entity where (deleted_with is not null and deleted_at is null)
    union all select part.id from entity part join entity root on root.id = part.deleted_with
      where root.deleted_at is null
    union all select id from entity join erased using (id)`);
  expect(rows).toEqual([]);
  const { rows: loops } = await workspace.sql.query(`
    with recursive up as (
      select id, parent_id from document where parent_id is not null
      union select up.id, document.parent_id from up join document on document.id = up.parent_id
    ) select id from up where parent_id = id`);
  expect(loops).toEqual([]);
  const { rows: crossed } = await workspace.sql.query(`
    select task.id from task join task main on main.id = task.parent_id
    where main.parent_id = task.id or task.project_id is not null`);
  expect(crossed).toEqual([]);
}

const shown = (device: Device, id: string) => device.client.get(id) !== undefined;

describe("every type", () => {
  it("arrives on other devices with all its fields, also when it was made offline", async () => {
    // Mentions are found by the names a device knows.
    await eventually(() => expect(a.client.actors.map(({ id }) => id)).toContain(ben.actor.id));
    a.goOffline();
    const { client } = a;
    const ids: string[] = [];
    const make = async <T extends EntityType>(type: T, data: CreateData<T>) => {
      const id = await client.create(type, data);
      ids.push(id);
      return id;
    };
    const companyId = await make("company", { name: "Example Ltd", kind: "customer", vatId: "X1" });
    const contactId = await make("contact", { name: "Mia Muster", companyId, role: "Owner" });
    const ownerId = anna.actor.id;
    const opportunityId = await make("opportunity", {
      name: "New website",
      companyId,
      contactId,
      ownerId,
      amount: 1_250_000,
      probability: 60,
      closesOn: "2026-03-31",
    });
    const projectId = await make("project", {
      name: "Website",
      companyId,
      contactId,
      dueOn: "2026-06-30",
    });
    await make("opportunity_contact", {
      opportunityId,
      contactId,
      roles: ["champion"],
      note: "Mia",
    });
    const goalId = await make("goal", {
      title: "Ten customers",
      measuredBy: "Contracts",
      summary: "Four of ten",
      targetOn: "2026-12-31",
      ownerId,
    });
    await make("project", { name: "Launch", area: "sales", goalId, opportunityId, icon: "🚀" });
    await make("task", { title: "Call", projectId, aboutId: contactId, dueOn: "2026-02-01" });
    await make("task", {
      title: "Contract",
      status: "waiting",
      waitingFor: "Their lawyer",
      assigneeId: ownerId,
      dueOn: "2026-02-09",
    });
    await make("document", { title: "Notes", companyId, contactId, projectId, icon: "📝" });
    await make("document", { title: "About the deal", aboutId: opportunityId });
    const meetingId = await make("meeting", {
      title: "Kick-off",
      startsAt: "2026-02-03T10:00:00+01:00",
      companyId,
      opportunityId,
      projectId,
    });
    await make("attendee", { meetingId, contactId });
    await make("attendee", { meetingId, actorId: ben.actor.id });
    await make("attendee", { meetingId, name: "Somebody new" });
    await make("reference", { fromId: meetingId, toId: opportunityId });
    await make("meeting", { title: "Long ago", type: "retro", on: "2024-05-01" });
    await make("transcript", { meetingId });
    const ideaId = await make("idea", { title: "Export", need: "Reports", product: "App", goalId });
    const feedbackId = await make("feedback", {
      statement: "I copy it by hand",
      companyId,
      contactId,
      meetingId,
      at: 1_005,
      saidOn: "2026-02-03",
      important: true,
    });
    await make("reference", { fromId: feedbackId, toId: ideaId, kind: "source" });
    const proposalId = await make("proposal", {
      title: "Offer",
      opportunityId,
      companyId,
      contactId,
      projectId,
      validUntil: "2026-04-01",
    });
    await make("line_item", {
      proposalId,
      title: "Design",
      quantity: 2.5,
      unitPrice: 12_000,
      taxRate: 20,
      position: "a1",
    });
    const recurringId = await make("expense", {
      title: "Hosting",
      amount: 1_900,
      tax: 317,
      rhythm: "monthly",
      dueOn: "2026-01-31",
      endsOn: "2026-12-31",
      companyId,
      contactId,
      projectId,
    });
    await make("expense", {
      title: "Hosting, with more storage",
      reference: "R-17",
      billedOn: "2026-02-20",
      amount: 2_500,
      dueOn: "2026-02-28",
      recurringId,
      recurringOn: "2026-02-28",
    });
    const forecastId = await make("expense", {
      title: "Consulting",
      isForecast: true,
      amount: 400_000,
      dueOn: "2026-05-15",
    });
    await make("expense", {
      title: "Consulting, as charged",
      amount: 385_000,
      dueOn: "2026-05-20",
      recurringId: forecastId,
      recurringOn: "2026-05-15",
    });
    await make("income", {
      title: "First half",
      amount: 750_000,
      dueOn: "2026-05-01",
      proposalId,
      projectId,
      companyId,
      contactId,
    });
    const invoiceId = await make("invoice", {
      title: "Website",
      companyId,
      contactId,
      projectId,
      proposalId,
      servedFrom: "2026-03-01",
      reference: "PO 12",
    });
    await make("line_item", {
      invoiceId,
      title: "Design",
      quantity: 2.5,
      unitPrice: 12_000,
      taxRate: 20,
      position: "a1",
    });
    const parentId = await make("comment", {
      targetId: opportunityId,
      body: "@Ben, looks good?",
      resolvedAt: "2026-02-03T10:00:00.000Z",
    });
    await make("comment", { targetId: opportunityId, parentId, body: "Yes" });
    const { templateId } = releases;
    const assetId = await make("asset", {
      title: "One page",
      templateId,
      aboutId: projectId,
      config: { a: [1] },
    });
    const conversationId = await make("conversation", { name: "Website" });
    await make("participant", { conversationId, actorId: ben.actor.id });
    const replyToId = await make("message", { conversationId, body: "Hello @Ben" });
    await make("message", { conversationId, body: "Are you there?", replyToId });
    // Only the server can count, and knows what there is to draw with.
    const byServer: Record<string, object> = {
      [proposalId]: { number: 1 },
      [assetId]: {
        templateRelease: releases.template.release,
        designRelease: releases.designSystem.release,
      },
    };
    const local = ids.map((id) => ({ ...client.get(id)?.data, ...byServer[id] }));
    a.goOnline();
    await settle();
    // What was shown offline is exactly what the server stored.
    expect(ids.map((id) => a.client.get(id)?.data)).toEqual(local);
    expect(ids.map((id) => b.client.get(id)?.data)).toEqual(local);
    expect(b.client.get(meetingId)?.data).toMatchObject({ startsAt: "2026-02-03T09:00:00.000Z" });
    await checkIntegrity();
  });

  it("needs nothing else, unless it is a part of something", async () => {
    for (const { type, field, kind } of allRelations) {
      const { create, defaults } = entityDefinitions[type];
      const { shape } = create as unknown as { shape: Record<string, z.ZodType> };
      // A part may still have a choice of what it belongs to.
      if (kind === "part") continue;
      // Only the server makes an invoice that cancels another one, or a task that comes again.
      if (field === "cancelsId" || field === "previousId") continue;
      // Without a template there is nothing to make. Once it is made, it can go.
      if (type === "asset" && field === "templateId") continue;
      expect(shape[field]?.safeParse(null).success, `${type}.${field}`).toBe(true);
      expect(defaults, `${type}.${field}`).toHaveProperty(field, null);
    }
    // The database agrees.
    for (const { type, field, kind } of allRelations) {
      if (kind === "part") continue;
      const { rows } = await workspace.sql.query(
        `select is_nullable from information_schema.columns where table_name = $1 and column_name = $2`,
        [type, field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)],
      );
      expect(rows, `${type}.${field}`).toEqual([{ is_nullable: "YES" }]);
    }
  });

  it("works for a person without a company, and stays when they are erased", async () => {
    const { client } = a;
    const contactId = await client.create("contact", { name: "Mia" });
    const money = { amount: 100, contactId } as const;
    const moneyId = await client.create("income", {
      ...money,
      title: "Lesson",
      dueOn: "2026-05-01",
    });
    const ids = [
      moneyId,
      await client.create("project", { name: "Lessons", contactId }),
      await client.create("document", { title: "Notes", contactId }),
      await client.create("opportunity", { name: "More lessons", contactId }),
      await client.create("proposal", { title: "Offer", contactId }),
      await client.create("invoice", { title: "Lessons", contactId }),
      await client.create("income", {
        ...money,
        title: "Lessons",
        rhythm: "monthly",
        dueOn: "2026-05-01",
      }),
    ];
    const taskId = await client.create("task", { title: "Remind her", aboutId: moneyId });
    await settle();
    expect(b.client.get(contactId)?.data).toMatchObject({ companyId: null });
    expect(b.client.get(taskId)?.data).toMatchObject({ aboutId: moneyId });

    await client.delete("contact", contactId);
    await settle();
    // In the trash, the link is only not shown. It works again when she is back.
    for (const id of ids) expect(b.client.get(id)?.data).toMatchObject({ contactId });
    await client.erase("contact", contactId);
    await settle();
    for (const id of ids) expect(b.client.get(id)?.data).toMatchObject({ contactId: null });

    await client.delete("income", moneyId);
    await client.erase("income", moneyId);
    await settle();
    expect(b.client.get(taskId)?.data).toMatchObject({ title: "Remind her", aboutId: null });
    await checkIntegrity();
  });

  it("refuses links that make no sense", async () => {
    const task = await a.client.create("task", { title: "Not a project" });
    await a.client.create("task", { title: "Wrong", projectId: task });
    await eventually(() => expect(a.client.rejected).toHaveLength(1));
    expect(a.client.rejected[0]?.reason).toBe("projectId cannot be a task");
    await a.client.dismissRejected(a.client.rejected[0]?.mutation.id ?? "");
  });
});

/** A project with everything that can hang on it. */
async function projectWithWork() {
  const { client } = a;
  const companyId = await client.create("company", { name: "Example" });
  const projectId = await client.create("project", { name: "Move", companyId });
  const taskId = await client.create("task", { title: "Pack", projectId });
  const commentId = await client.create("comment", { targetId: taskId, body: "Careful" });
  const documentId = await client.create("document", { title: "Plan", projectId });
  const moneyId = await client.create("expense", {
    title: "Van",
    amount: 9_900,
    dueOn: "2026-05-01",
    projectId,
  });
  await settle();
  return { companyId, projectId, taskId, commentId, documentId, moneyId };
}

describe("every relation", () => {
  /** What an entity of each type needs to exist. */
  const minimal: { [T in EntityType]?: () => object | Promise<object> } = {
    category: () => ({ title: "Category", kind: "income" }),
    company: () => ({ name: "Company" }),
    contact: () => ({ name: "Contact" }),
    opportunity: () => ({ name: "Opportunity" }),
    opportunity_contact: async () => ({
      opportunityId: await make("opportunity"),
      contactId: await make("contact"),
    }),
    goal: () => ({ title: "Goal" }),
    transcript: async () => ({ meetingId: await make("meeting") }),
    idea: () => ({ title: "Idea" }),
    feedback: () => ({ statement: "Feedback" }),
    automation: () => ({ title: "Automation" }),
    run: async () => ({ automationId: await make("automation") }),
    project: () => ({ name: "Project" }),
    task: () => ({ title: "Task" }),
    document: () => ({ title: "Document" }),
    meeting: () => ({ title: "Meeting" }),
    proposal: () => ({ title: "Proposal" }),
    income: () => ({ title: "Grant", amount: 1, dueOn: "2026-01-01" }),
    expense: () => ({ title: "Rent", amount: 1, dueOn: "2026-01-01" }),
    invoice: () => ({ title: "Invoice" }),
    line_item: () => ({ title: "Item" }),
    attendee: async () => ({ meetingId: await make("meeting") }),
    design_system: () => releases.designSystem,
    template: () => releases.template,
    asset: async () => ({ title: "Asset", templateId: await make("template") }),
    reference: async () => ({ fromId: await make("meeting"), toId: await make("project") }),
    conversation: () => ({}),
    participant: () => ({ actorId: ben.actor.id }),
    message: async () => ({ conversationId: await make("conversation"), body: "Message" }),
    file: () => ({ name: "File", hash: "0".repeat(64), size: 1, mimeType: "text/plain" }),
    comment: async () => ({ targetId: await make("task"), body: "Comment" }),
  };

  async function make(type: EntityType, links: object = {}): Promise<string> {
    const data = { ...(await minimal[type]?.()), ...links } as CreateData<EntityType>;
    const id = await a.client.create(type, data);
    if (type === "conversation") {
      await a.client.create("participant", { conversationId: id, actorId: ben.actor.id });
    }
    return id;
  }

  /** What else has to fit when something points to `whole`. */
  function besides(type: EntityType, field: string, whole: string): object {
    const { data } = a.client.get(whole) as Entity;
    if (field === "parentId" && "targetId" in data) return { targetId: data.targetId };
    if (field === "replyToId" && "conversationId" in data) {
      return { conversationId: data.conversationId };
    }
    if (field === "recurringId") return { recurringOn: "2026-02-01" };
    if (field === "finalId") return { kind: "advance" };
    return type === "attendee" && field === "meetingId" ? { name: "Somebody" } : {};
  }

  it("is kept, emptied or taken along exactly as the contracts say", async () => {
    // Only the server makes notifications, invoices that cancel others and tasks that come again. They
    // have tests of their own.
    const cases = await Promise.all(
      allRelations
        .filter(({ type, field }) => type !== "notification" && field !== "cancelsId")
        .filter(({ field }) => field !== "previousId")
        // An asset has to be about its proposal already, see `proposals.test.ts`.
        .filter(({ field }) => field !== "layoutId")
        // Expenses have categories of their own.
        .filter(({ type, field }) => type !== "expense" || field !== "categoryId")
        // There is only one of them, see below.
        .filter(({ type }) => type !== "settings")
        .flatMap(({ to, ...relation }) => to.map((wholeType) => ({ ...relation, wholeType })))
        // Whoever is in a conversation already is not added again.
        .filter(({ type }) => type !== "participant")
        .map(async ({ type, field, kind, wholeType }) => {
          const whole = await make(wholeType);
          const id = await make(type, { ...besides(type, field, whole), [field]: whole });
          return {
            type,
            field,
            kind,
            wholeType,
            whole,
            id,
            name: `${type}.${field} > ${wholeType}`,
          };
        }),
    );
    expect(cases.length).toBeGreaterThan(50);
    await settle();
    const linkOf = ({ client }: Device, { id, field }: (typeof cases)[number]) =>
      (client.get(id)?.data as unknown as Record<string, unknown> | undefined)?.[field];

    a.goOffline();
    for (const { wholeType, whole } of cases) await a.client.delete(wholeType, whole);
    const checkTrash = (device: Device) => {
      for (const each of cases) {
        expect(shown(device, each.whole), each.name).toBe(false);
        expect(shown(device, each.id), each.name).toBe(each.kind === "link");
      }
    };
    // The device knows at once, and the server agrees.
    checkTrash(a);
    a.goOnline();
    await settle();
    for (const device of [a, b]) checkTrash(device);
    await checkIntegrity();

    for (const { wholeType, whole } of cases) await a.client.restore(wholeType, whole, 1);
    await settle();
    for (const device of [a, b]) {
      for (const each of cases) expect(linkOf(device, each), each.name).toBe(each.whole);
    }
    await checkIntegrity();

    for (const { wholeType, whole } of cases) {
      await a.client.delete(wholeType, whole);
      await a.client.erase(wholeType, whole);
    }
    await settle();
    for (const device of [a, b]) {
      for (const each of cases) {
        expect(device.client.isDeleted(each.whole), each.name).toBe(false);
        expect(device.client.isDeleted(each.id), each.name).toBe(false);
        expect(shown(device, each.id), each.name).toBe(each.kind === "link");
        if (each.kind === "link") expect(linkOf(device, each), each.name).toBeNull();
      }
    }
    await checkIntegrity();
  }, 60_000);

  it("keeps what the settings point to only as long as it is there", async () => {
    const { client } = a;
    const links = {
      logoId: await make("file"),
      invoiceTemplateId: await releases.publishFor("invoice"),
      proposalTemplateId: await releases.publishFor("proposal"),
    };
    await settle();
    await client.update("settings", SETTINGS_ID, links);
    await settle();
    expect(b.client.get(SETTINGS_ID)?.data).toMatchObject(links);
    for (const [field, id] of Object.entries(links)) {
      const type = field === "logoId" ? "file" : "template";
      await client.delete(type, id);
      await client.erase(type, id);
    }
    await settle();
    for (const { client } of [a, b]) {
      expect(client.get(SETTINGS_ID)?.data).toMatchObject({
        logoId: null,
        invoiceTemplateId: null,
        proposalTemplateId: null,
      });
    }
    await checkIntegrity();
  });

  it("lets any record refer to any number of others", async () => {
    const meetingId = await a.client.create("meeting", { title: "Daily" });
    const about = [
      await a.client.create("project", { name: "One" }),
      await a.client.create("project", { name: "Two" }),
      await a.client.create("opportunity", { name: "Three" }),
    ];
    for (const toId of about) await a.client.create("reference", { fromId: meetingId, toId });
    await settle();
    const found = () => b.client.list("reference").filter(({ data }) => data.fromId === meetingId);
    expect(found().map(({ data }) => data.toId)).toEqual(expect.arrayContaining(about));

    // It is no use without either side, and comes back with it.
    await a.client.delete("project", about[0] as string);
    await settle();
    expect(found()).toHaveLength(2);
    await a.client.restore("project", about[0] as string, 1);
    await settle();
    expect(found()).toHaveLength(3);

    const [one] = found();
    await expect(
      a.client.create("reference", { fromId: meetingId, toId: meetingId }),
    ).rejects.toThrow();
    await expect(
      workspace.sql.query("update reference set to_id = from_id where id = $1", [one?.id]),
    ).rejects.toThrow("reference_to_another");
    await expect(
      workspace.sql.query("update reference set to_id = id where id = $1", [one?.id]),
    ).rejects.toThrow("cannot be a reference");
  });

  it("lets somebody take part in a meeting as a member, a contact or just a name", async () => {
    const meetingId = await a.client.create("meeting", { title: "Lunch" });
    const id = await a.client.create("attendee", { meetingId, name: "Somebody" });
    await settle();
    expect(b.client.get(id)?.data).toMatchObject({
      actorId: null,
      contactId: null,
      name: "Somebody",
    });
    const contactId = await a.client.create("contact", { name: "Mia" });
    for (const who of [{}, { contactId, name: "Mia" }, { name: " " }]) {
      await expect(a.client.create("attendee", { meetingId, ...who })).rejects.toThrow();
    }
    await expect(
      workspace.sql.query("update attendee set contact_id = $1 where id = $2", [contactId, id]),
    ).rejects.toThrow("attendee_is_somebody");
  });
});

describe("subtasks", () => {
  const make = (title: string, data: object = {}, device = a) =>
    device.client.create("task", { title, ...data });
  const dataOf = ({ client }: Device, id: string) => client.get(id)?.data;

  it("go and come back with their main task, and are in its project", async () => {
    const projectId = await a.client.create("project", { name: "Move" });
    const other = await a.client.create("project", { name: "Party" });
    const main = await make("Main", { projectId });
    const step = await make("Step", { parentId: main, projectId: other });
    const alone = await make("Alone", { parentId: main });
    await settle();
    for (const device of [a, b]) {
      expect(dataOf(device, step)).toMatchObject({ parentId: main, projectId: null });
    }
    // Neither the device nor the server let it say something else than its main task.
    a.goOffline();
    await a.client.update("task", step, { projectId: other });
    expect(dataOf(a, step)).toMatchObject({ projectId: null });
    a.goOnline();
    await settle();

    await a.client.delete("task", main);
    await settle();
    for (const device of [a, b])
      for (const id of [main, step]) expect(shown(device, id)).toBe(false);
    await a.client.restore("task", main, 1);
    await settle();
    for (const id of [main, step, alone]) expect(shown(b, id)).toBe(true);

    // Taken out, it stays in the project, unless somebody says otherwise.
    await a.client.update("task", step, { parentId: null });
    await settle();
    expect(dataOf(b, step)).toMatchObject({ parentId: null, projectId });
    await a.client.update("task", alone, { parentId: null, projectId: other });
    await a.client.update("task", step, { parentId: main });
    await settle();
    expect(dataOf(b, alone)).toMatchObject({ parentId: null, projectId: other });

    await a.client.delete("project", projectId);
    await settle();
    expect(shown(b, step)).toBe(false);
    await a.client.erase("project", projectId);
    await settle();
    for (const id of [main, step]) expect(b.client.isDeleted(id)).toBe(false);
    expect(shown(b, alone)).toBe(true);
    await checkIntegrity();
  });

  it("have only one level, also when two people change them offline", async () => {
    const [one, two, three] = [await make("One"), await make("Two"), await make("Three")];
    await settle();
    a.goOffline();
    b.goOffline();
    await a.client.update("task", two, { parentId: one });
    // Goes to the main task of the one it was put into.
    await b.client.update("task", three, { parentId: two });
    a.goOnline();
    await settle(a);
    b.goOnline();
    await settle();
    for (const device of [a, b]) {
      expect(dataOf(device, two)).toMatchObject({ parentId: one });
      expect(dataOf(device, three)).toMatchObject({ parentId: one });
    }
    const refused = async (id: string, parentId: string, reason: string) => {
      await a.client.update("task", id, { parentId });
      await eventually(() => expect(a.client.pendingCount).toBe(0));
      expect(a.client.rejected).toMatchObject([{ reason: expect.stringContaining(reason) }]);
      await a.client.dismissRejected(a.client.rejected[0]?.mutation.id ?? "");
    };
    const other = await make("Other");
    await refused(one, other, "has subtasks");
    await refused(one, two, "of itself");
    await refused(other, other, "of itself");

    // Going back to an earlier version keeps its place if the old one is no longer possible.
    await a.client.update("task", other, { parentId: one });
    await settle();
    await a.client.update("task", other, { parentId: null, title: "Other, renamed" });
    const step = await make("Step", { parentId: other });
    await settle();
    await a.client.delete("task", other);
    await a.client.restore("task", other, 1);
    await settle();
    expect(dataOf(b, other)).toMatchObject({ parentId: null });
    expect(dataOf(b, step)).toMatchObject({ parentId: other });
    await expect(
      workspace.sql.query("update task set parent_id = id where id = $1", [other]),
    ).rejects.toThrow("task_inside");
    await checkIntegrity();
  });
});

describe("nested documents", () => {
  const make = (title: string, parentId: string | null = null, device = a) =>
    device.client.create("document", { title, parentId });
  const titles = ({ client }: Device, ids: string[]) =>
    outlineOf(client.list("document"))
      .filter(({ item }) => ids.includes(item.id))
      .map(({ item, depth }) => `${depth} ${item.data.title}`);

  it("keep their order, and go and come back with what they are inside of", async () => {
    const top = await make("Top");
    const first = await make("First", top);
    const second = await make("Second", top);
    const deep = await make("Deep", first);
    const commentId = await a.client.create("comment", { targetId: deep, body: "Comment" });
    const ids = [top, first, second, deep];
    await settle();
    const all = ["0 Top", "1 First", "2 Deep", "1 Second"];
    for (const device of [a, b]) expect(titles(device, ids)).toEqual(all);

    a.goOffline();
    await a.client.delete("document", top);
    expect(titles(a, ids)).toEqual([]);
    a.goOnline();
    await settle();
    for (const device of [a, b]) {
      expect(titles(device, ids)).toEqual([]);
      expect(shown(device, commentId)).toBe(false);
    }
    await a.client.restore("document", top, 1);
    await settle();
    for (const device of [a, b]) expect(titles(device, ids)).toEqual(all);
    expect(shown(b, commentId)).toBe(true);

    // One that is moved goes to the end, and takes along what is inside it.
    await a.client.update("document", first, { parentId: second });
    await settle();
    expect(titles(b, ids)).toEqual(["0 Top", "1 Second", "2 First", "3 Deep"]);
    // Restored alone, it stands at the top until the rest is back.
    await a.client.delete("document", top);
    await settle();
    await a.client.restore("document", first, 2);
    await settle();
    expect(titles(b, ids)).toEqual(["0 First", "1 Deep"]);
    await a.client.erase("document", top);
    await settle();
    expect(titles(b, ids)).toEqual(["0 First", "1 Deep"]);
    expect(b.client.get(first)?.data).toMatchObject({ parentId: null });
    await checkIntegrity();
  });

  it("never end up inside each other, also when two people move them offline", async () => {
    const [one, two] = [await make("One"), await make("Two")];
    await settle();
    a.goOffline();
    b.goOffline();
    await a.client.update("document", one, { parentId: two });
    await b.client.update("document", two, { parentId: one });
    a.goOnline();
    await settle(a);
    b.goOnline();
    await eventually(() => expect(b.client.pendingCount).toBe(0));
    expect(b.client.rejected).toMatchObject([
      { mutation: { entityId: two }, reason: expect.stringContaining("inside itself") },
    ]);
    await b.client.dismissRejected(b.client.rejected[0]?.mutation.id ?? "");
    await settle();
    for (const device of [a, b]) expect(titles(device, [one, two])).toEqual(["0 Two", "1 One"]);
    // Not by going back to an earlier version either. The rest of that version comes back.
    await a.client.update("document", one, { parentId: null });
    await a.client.update("document", two, { parentId: one, title: "Two, renamed" });
    await settle();
    await a.client.delete("document", one);
    await a.client.restore("document", one, 1);
    await settle();
    expect(titles(b, [one, two])).toEqual(["0 One", "1 Two, renamed"]);
    const move = "update document set parent_id = $1 where id = $2";
    await expect(workspace.sql.query(move, [two, one])).rejects.toThrow("inside itself");
    await expect(workspace.sql.query(move, [one, one])).rejects.toThrow("inside itself");
  });

  it("keep one that somebody offline puts into something that is erased meanwhile", async () => {
    const top = await make("Gone");
    await settle();
    b.goOffline();
    const late = await make("Late", top, b);
    await a.client.delete("document", top);
    await a.client.erase("document", top);
    await settle(a);
    b.goOnline();
    await settle();
    expect(titles(a, [late])).toEqual(["0 Late"]);
  });
});

describe("limits", () => {
  interface Known {
    unwrap?: () => Known;
    def: { type: string };
    format?: string | null;
    maxLength?: number | null;
    minValue?: number | null;
    maxValue?: number | null;
  }

  /** The most and the least that the contracts allow in a field, or nothing if it is something else. */
  function extremesOf(name: string, optional: unknown): unknown[] {
    let schema = optional as Known;
    while (schema.unwrap && schema.def.type !== "array") schema = schema.unwrap();
    if (schema.def.type === "array")
      return extremesOf(name, schema.unwrap?.()).map((each) => [each]);
    if (schema.format === "date") return ["1000-01-01", "9999-12-31"];
    if (schema.def.type === "number") return [schema.minValue, schema.maxValue];
    if (schema.def.type !== "string" || name === "position" || !schema.maxLength) return [];
    // Emojis are two characters here and one in the database.
    return ["\u{1F600}".repeat(schema.maxLength / 2), "x".repeat(schema.maxLength)];
  }

  it("takes everything the contracts allow", async () => {
    const { client } = a;
    const taskId = await client.create("task", { title: "Task" });
    const meetingId = await client.create("meeting", { title: "Meeting" });
    const proposalId = await client.create("proposal", { title: "Proposal" });
    const conversationId = await client.create("conversation", {});
    const opportunityId = await client.create("opportunity", { name: "Opportunity" });
    const contactId = await client.create("contact", { name: "Contact" });
    const minimal: { [T in EntityType]?: object } = {
      company: { name: "x" },
      contact: { name: "x" },
      opportunity: { name: "x" },
      opportunity_contact: { opportunityId, contactId },
      goal: { title: "x" },
      idea: { title: "x" },
      feedback: { statement: "x" },
      automation: { title: "x" },
      project: { name: "x" },
      task: { title: "x" },
      document: { title: "x" },
      meeting: { title: "x" },
      attendee: { meetingId },
      proposal: { title: "x" },
      line_item: { proposalId, title: "x" },
      income: { title: "x", amount: 1, dueOn: "2026-01-01" },
      expense: { title: "x", amount: 1, dueOn: "2026-01-01", rhythm: "monthly" },
      invoice: { title: "x" },
      conversation: {},
      message: { conversationId },
      file: { name: "x", hash: "0".repeat(64), size: 1, mimeType: "" },
      comment: { targetId: taskId, body: "x" },
    };
    /** What does not go together, see `closing.ts`. */
    const without: { [T in EntityType]?: string[] } = {
      income: ["endsOn", "settledUntil"],
      expense: ["paidOn"],
    };
    let count = 0;
    for (const [type, data] of Object.entries(minimal) as [EntityType, object][]) {
      const { shape } = entityDefinitions[type].create as unknown as { shape: object };
      for (const which of [0, 1]) {
        const extreme = Object.entries(shape).flatMap(([name, schema]) => {
          if (without[type]?.includes(name)) return [];
          const value = extremesOf(name, schema)[which];
          return value === undefined || value === null ? [] : [[name, value]];
        });
        count += extreme.length;
        const all = { ...data, ...Object.fromEntries(extreme) } as CreateData<EntityType>;
        const id = await client.create(type, all);
        await eventually(() => expect(client.pendingCount).toBe(0));
        expect(client.rejected, type).toEqual([]);
        expect(client.get(id)?.data, type).toMatchObject(Object.fromEntries(extreme));
      }
    }
    expect(count).toBeGreaterThan(80);
  }, 60_000);

  it("refuses the rest, whoever writes it", async () => {
    const { client } = a;
    const taskId = await client.create("task", { title: "Task" });
    const companyId = await client.create("company", { name: "Company" });
    const moneyId = await client.create("income", {
      title: "Income",
      amount: 1,
      dueOn: "2026-01-01",
    });
    const proposalId = await client.create("proposal", { title: "Proposal" });
    const itemId = await client.create("line_item", { proposalId, title: "Item" });
    const messages = await Promise.all(
      ["One", "Two"].map(async (name) => {
        const conversationId = await client.create("conversation", { name });
        return client.create("message", { conversationId, body: name });
      }),
    );
    await settle(a);
    const refused: [string, unknown[], string][] = [
      ["update task set title = '  ' where id = $1", [taskId], "task_named"],
      ["update task set title = repeat('x', 501) where id = $1", [taskId], "task_named"],
      ["update task set due_on = 'infinity' where id = $1", [taskId], "task_days"],
      ["update task set position = '' where id = $1", [taskId], "task_placed"],
      ["update document set position = null", [], "position"],
      ["update company set email = repeat('x', 501) where id = $1", [companyId], "company_fits"],
      ["update income set amount = -1 where id = $1", [moneyId], "income_amount"],
      ["update proposal set number = 0 where id = $1", [proposalId], "proposal_number_positive"],
      ["update line_item set quantity = 'NaN' where id = $1", [itemId], "line_item_quantity"],
      ["update settings set currency = 'euro'", [], "settings_currency"],
      ["update entity set version = 0 where id = $1", [taskId], "entity_versioned"],
      ["update message set reply_to_id = $1 where id = $2", messages, "message_thread"],
      ["delete from task where id = $1", [taskId], "has no fields"],
      ["update entity set type = 'project' where id = $1", [taskId], "has no fields"],
      ["insert into feed_state default values", [], "feed_state_single"],
      ["insert into body_update values (-1, $1, '')", [itemId], "entity_id cannot be a line_item"],
      ["update actor set owner_id = id", [], "actor_owned"],
    ];
    for (const [query, values, reason] of refused) {
      await expect(workspace.sql.query(query, values), query).rejects.toThrow(reason);
    }
    await checkIntegrity();
  });
});

describe("the database itself", () => {
  it("refuses rows and links of the wrong type", async () => {
    const { client } = a;
    const taskId = await client.create("task", { title: "Task" });
    const ids: Partial<Record<EntityType, string>> = { task: taskId };
    ids.company = await client.create("company", { name: "Example Ltd" });
    ids.document = await client.create("document", { title: "Document" });
    ids.comment = await client.create("comment", { targetId: taskId, body: "Comment" });
    ids.line_item = await client.create("line_item", {
      invoiceId: await client.create("invoice", { title: "Invoice" }),
      title: "Item",
    });
    await settle(a);
    const { sql } = workspace;
    for (const type of entityTypes) {
      const wrong = type === "line_item" ? taskId : ids.line_item;
      // Only the type is wrong, so this gets as far as the trigger.
      await expect(
        sql.query(
          `insert into "${type}" select * from jsonb_populate_record(null::"${type}", $1)`,
          [{ id: wrong }],
        ),
        type,
      ).rejects.toThrow("id cannot be a");
    }
    // Links to several types, exactly as the contracts say.
    for (const { type, field, to } of allRelations.filter((relation) => relation.to.length > 1)) {
      const column = field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      const { rows } = await sql.query(`select tgargs as args from pg_trigger where tgname = $1`, [
        `${type}_types`,
      ]);
      const args = (rows[0].args as Buffer).toString().split("\0");
      expect(args[args.indexOf(column) + 1]?.split(",").sort(), type).toEqual([...to].sort());
    }
    await expect(
      sql.query("update task set about_id = $1 where id = $2", [ids.line_item, taskId]),
    ).rejects.toThrow("about_id cannot be a line_item");
    await expect(
      sql.query("update task set status = 'done' where id = $1", [taskId]),
    ).rejects.toThrow("task_closed");
  });
});

describe("closing", () => {
  const closedAt = (device: Device, id: string) => {
    const data = device.client.get(id)?.data;
    return data && "closedAt" in data ? data.closedAt : undefined;
  };

  it("notes when it really happened, also without a connection", async () => {
    const taskId = await a.client.create("task", { title: "Call" });
    const dealId = await a.client.create("opportunity", { name: "Deal" });
    await settle();
    a.goOffline();
    await a.client.update("task", taskId, { status: "done", assigneeId: anna.actor.id });
    await a.client.update("opportunity", dealId, { stage: "lost", lostReason: "Too expensive" });
    const [task, deal] = [closedAt(a, taskId), closedAt(a, dealId)];
    expect(task && deal).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    a.goOnline();
    await settle();
    for (const device of [a, b]) {
      expect([closedAt(device, taskId), closedAt(device, dealId)]).toEqual([task, deal]);
    }
    // Other changes do not move it, and opening it again removes it.
    await b.client.update("task", taskId, { title: "Reached them" });
    await b.client.update("opportunity", dealId, { stage: "negotiation" });
    await settle();
    expect([closedAt(a, taskId), closedAt(a, dealId)]).toEqual([task, null]);
  });

  it("does not contradict itself when two change the status at once", async () => {
    const id = await a.client.create("task", { title: "Both", assigneeId: anna.actor.id });
    await settle();
    a.goOffline();
    b.goOffline();
    await a.client.update("task", id, { status: "done" });
    await b.client.update("task", id, { status: "waiting" });
    a.goOnline();
    await settle(a);
    b.goOnline();
    await settle();
    for (const { client } of [a, b]) {
      expect(client.get(id)?.data).toMatchObject({ status: "waiting", closedAt: null });
    }
  });

  it("does not believe a clock that is ahead", async () => {
    const id = await a.client.create("task", {
      title: "Tomorrow",
      status: "done",
      assigneeId: anna.actor.id,
      closedAt: "2100-01-01T00:00:00Z",
    });
    await settle();
    expect(Date.parse(closedAt(b, id) ?? "")).toBeLessThanOrEqual(Date.now());
  });
});

describe("a new version of the app", () => {
  it("loads what it did not know about before, and works without a connection until then", async () => {
    const id = await a.client.create("task", {
      title: "Before",
      status: "next",
      assigneeId: anna.actor.id,
    });
    const gone = await a.client.create("task", { title: "Gone" });
    await settle();
    const store = (device: Device) =>
      (device.client as unknown as { store: { db: { get: Get; put: Put } } }).store.db;
    type Get = (store: string, key: string) => Promise<Record<string, unknown>>;
    type Put = (store: string, value: unknown, key?: string) => Promise<void>;
    // Without a connection from here on: an answer that is still on its way would be stored as well.
    a.goOffline();
    a.crash();
    await a.start();
    // As if stored by a version that had no due dates.
    const old = (await store(a).get("entities", id)) as { data: Record<string, unknown> };
    delete old.data.dueOn;
    await store(a).put("entities", old);
    await store(a).put(
      "state",
      { ...(await store(a).get("state", "state")), shape: "old" },
      "state",
    );
    a.crash();
    await b.client.update("task", id, { dueOn: "2026-05-05" });
    await b.client.delete("task", gone);
    await b.client.erase("task", gone);
    await settle(b);
    await a.start();
    expect(a.client.get(id)?.data).toMatchObject({ title: "Before", dueOn: null });
    await a.client.update("task", id, { title: "After" });
    a.goOnline();
    await settle();
    expect(a.client.get(id)?.data).toMatchObject({ title: "After", dueOn: "2026-05-05" });
    expect(await a.contents()).not.toContain(gone);
    expect((await store(a).get("state", "state")).shape).toContain("task(");
  });
});

describe("deleting", () => {
  it("takes along what belongs to it, at once and offline, and brings it back", async () => {
    const all = await projectWithWork();
    const [gone, stays] = [
      [all.projectId, all.taskId, all.commentId],
      [all.companyId, all.documentId, all.moneyId],
    ];
    const check = (device: Device, deleted: boolean) => {
      for (const id of gone) expect(shown(device, id)).toBe(!deleted);
      for (const id of stays) expect(shown(device, id)).toBe(true);
      const { trash } = device.client;
      expect(trash.some(({ id }) => id === all.projectId)).toBe(deleted);
      // One thing was deleted, so there is one thing to bring back.
      expect(trash.some(({ id }) => id === all.taskId || id === all.commentId)).toBe(false);
    };
    a.goOffline();
    await a.client.delete("project", all.projectId);
    check(a, true);
    a.goOnline();
    await settle();
    for (const device of [a, b]) check(device, true);
    await checkIntegrity();

    b.goOffline();
    await b.client.restore("project", all.projectId, b.client.trash.at(-1)?.version ?? 0);
    check(b, false);
    b.goOnline();
    await settle();
    for (const device of [a, b]) check(device, false);
    expect(a.client.get(all.taskId)?.data).toMatchObject({ projectId: all.projectId });
    await checkIntegrity();
  });

  it("does not bring back what had been deleted before", async () => {
    const all = await projectWithWork();
    await a.client.delete("comment", all.commentId);
    await a.client.delete("task", all.taskId);
    await a.client.delete("project", all.projectId);
    await settle();
    await a.client.restore("project", all.projectId, 2);
    await settle();
    expect(shown(b, all.projectId)).toBe(true);
    expect(shown(b, all.taskId)).toBe(false);
    // A comment makes no sense without its task, so that comes back as well.
    await a.client.restore("comment", all.commentId, 2);
    await settle();
    expect(shown(b, all.taskId) && shown(b, all.commentId)).toBe(true);
    await checkIntegrity();
  });

  it("lets a member come back alone, and works on after the rest is gone for good", async () => {
    const all = await projectWithWork();
    await a.client.delete("project", all.projectId);
    await settle();
    await a.client.restore("task", all.taskId, 1);
    await settle();
    expect(shown(b, all.taskId) && shown(b, all.commentId)).toBe(true);
    expect(shown(b, all.projectId)).toBe(false);

    await a.client.erase("project", all.projectId);
    await settle();
    for (const { client } of [a, b]) {
      for (const id of [all.taskId, all.documentId, all.moneyId]) {
        expect(client.get(id)?.data).toMatchObject({ projectId: null });
      }
      expect(client.isDeleted(all.projectId)).toBe(false);
    }
    // The first version still knows the project.
    await b.client.update("task", all.taskId, { title: "Changed" });
    await b.client.restore("task", all.taskId, 1);
    await settle();
    expect(b.client.get(all.taskId)?.data).toMatchObject({ title: "Pack", projectId: null });
    await checkIntegrity();
  });

  it("keeps what somebody offline adds to something that is deleted meanwhile", async () => {
    const all = await projectWithWork();
    b.goOffline();
    const comment = await b.client.create("comment", { targetId: all.taskId, body: "Late" });
    const task = await b.client.create("task", { title: "Late", projectId: all.projectId });
    await a.client.delete("project", all.projectId);
    await settle(a);
    b.goOnline();
    await settle();
    // The comment waits in the trash with its task. The task could stand alone, so it does.
    expect(shown(a, comment)).toBe(false);
    expect(shown(a, task)).toBe(true);
    await a.client.restore("project", all.projectId, 2);
    await settle();
    expect(shown(a, comment) && shown(b, comment)).toBe(true);
    await checkIntegrity();
  });

  it("takes changes that point to something erased meanwhile", async () => {
    const all = await projectWithWork();
    b.goOffline();
    const task = await b.client.create("task", { title: "Late", projectId: all.projectId });
    await b.client.update("document", all.documentId, { title: "New", projectId: all.projectId });
    const lost = await b.client.create("comment", { targetId: all.projectId, body: "Lost" });
    await a.client.delete("project", all.projectId);
    await a.client.erase("project", all.projectId);
    await settle(a);
    b.goOnline();
    await eventually(() => expect(b.client.pendingCount).toBe(0));
    // Nowhere to put this one. Whoever wrote it gets told.
    expect(b.client.rejected).toMatchObject([
      { mutation: { entityId: lost }, reason: "What this belongs to was deleted for good" },
    ]);
    await b.client.dismissRejected(b.client.rejected[0]?.mutation.id ?? "");
    await settle();
    expect(a.client.get(task)?.data).toMatchObject({ projectId: null });
    expect(a.client.get(all.documentId)?.data).toMatchObject({ title: "New", projectId: null });
    await checkIntegrity();
  });

  it("puts something back to waiting if another thing it needs is still in the trash", async () => {
    const contactId = await a.client.create("contact", { name: "Mia" });
    const meetingId = await a.client.create("meeting", { title: "Lunch" });
    const id = await a.client.create("attendee", { meetingId, contactId });
    await a.client.delete("meeting", meetingId);
    await a.client.delete("contact", contactId);
    await a.client.restore("meeting", meetingId, 2);
    await settle();
    expect(shown(b, meetingId)).toBe(true);
    expect(shown(b, id)).toBe(false);
    await checkIntegrity();
    await a.client.restore("contact", contactId, 2);
    await settle();
    expect(shown(a, id) && shown(b, id)).toBe(true);
  });

  it("leaves nothing behind when it erases", async () => {
    const proposalId = await a.client.create("proposal", { title: "secret-proposal" });
    await a.client.create("line_item", { proposalId, title: "secret-item" });
    const body = await a.client.openBody("proposal", proposalId);
    body.doc.getMap("test").set("note", "secret-body");
    body.close();
    await a.client.create("comment", { targetId: proposalId, body: "secret-comment" });
    await settle();
    await a.client.delete("proposal", proposalId);
    await a.client.erase("proposal", proposalId);
    await settle();
    const { rows: tables } = await workspace.sql.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    for (const { table_name: table } of tables) {
      const { rows } = await workspace.sql.query(
        `select from "${table}" t where t::text ~ 'secret-'`,
      );
      expect(rows, table).toHaveLength(0);
    }
    const { rows } = await workspace.sql.query("select from body_update where entity_id = $1", [
      proposalId,
    ]);
    expect(rows).toHaveLength(0);
    for (const device of [a, b]) expect(await device.contents()).not.toMatch(/secret-/);
  });

  it("empties the trash after 30 days", async () => {
    const all = await projectWithWork();
    await a.client.delete("project", all.projectId);
    await settle();
    await workspace.sql.query(
      "update entity set deleted_at = now() - interval '31 days' where $1 in (id, deleted_with)",
      [all.projectId],
    );
    while (await workspace.app.get(SyncService).eraseExpired());
    await settle();
    for (const { client } of [a, b]) {
      expect(client.isDeleted(all.projectId) || client.isDeleted(all.taskId)).toBe(false);
      expect(client.get(all.documentId)?.data).toMatchObject({ projectId: null });
    }
  });
});

const inbox = ({ client }: Device, aboutId: string) =>
  client.list("notification").filter(({ data }) => data.aboutId === aboutId && !data.done);

describe("inbox", () => {
  it("tells people when they are mentioned, assigned or answered, and nobody else", async () => {
    const id = await a.client.create("task", { title: "Paint", assigneeId: ben.actor.id });
    await eventually(() =>
      expect(inbox(b, id)).toMatchObject([{ data: { reason: "assigned", byId: anna.actor.id } }]),
    );
    await a.client.create("comment", { targetId: id, body: "In blue" });
    await a.client.create("comment", { targetId: id, body: "Or green" });
    await settle();
    expect(
      inbox(b, id)
        .map(({ data }) => data.reason)
        .sort(),
    ).toEqual(["assigned", "commented"]);
    const commentId = await a.client.create("comment", { targetId: id, body: "@ben, which one?" });
    await eventually(() => expect(inbox(b, id)).toHaveLength(3));
    expect(inbox(b, id).find(({ data }) => data.reason === "mentioned")?.data).toMatchObject({
      commentId,
    });
    expect(inbox(a, id)).toEqual([]);

    // Not even the devices of others get to see it.
    const pull = async (member: Member) => {
      const headers = { authorization: `Bearer ${member.token}` };
      const response = await fetch(`${workspace.url}/api/sync/pull`, { headers });
      const { entities } = (await response.json()) as PullResponse;
      return entities.filter(
        (entity): entity is Entity<"notification"> => entity.type === "notification",
      );
    };
    for (const member of [anna, ben]) {
      const recipients = (await pull(member)).map(({ data }) => data.recipientId);
      expect(new Set([...recipients, member.actor.id])).toEqual(new Set([member.actor.id]));
    }

    const [first] = inbox(b, id);
    await b.client.update("notification", first?.id ?? "", { done: true });
    await settle();
    expect(inbox(b, id)).toHaveLength(2);

    // It goes and comes with what it is about.
    await a.client.delete("task", id);
    await eventually(() => expect(inbox(b, id)).toHaveLength(0));
    await a.client.restore("task", id, 2);
    await eventually(() => expect(inbox(b, id)).toHaveLength(2));
  });

  it("cannot be written to by others", async () => {
    const id = await a.client.create("task", { title: "Mine", assigneeId: ben.actor.id });
    await eventually(() => expect(inbox(b, id)).toHaveLength(1));
    const [notification] = inbox(b, id);
    const push = (mutation: object) =>
      workspace.app.get(SyncService).push(anna.actor.id, [
        { id: randomUUID(), type: "notification", entityId: notification?.id, ...mutation } as {
          id: string;
        },
      ]);
    for (const mutation of [
      { op: "update", data: { done: true } },
      { op: "delete" },
      {
        op: "create",
        entityId: randomUUID(),
        data: { recipientId: ben.actor.id, reason: "assigned", aboutId: id, byId: ben.actor.id },
      },
    ]) {
      expect(await push(mutation)).toMatchObject([{ status: "rejected" }]);
    }
  });
});

describe("presence", () => {
  it("shows who edits which field, whatever the other one is looking at", async () => {
    const id = await a.client.create("task", { title: "Watch me" });
    const other = await a.client.create("task", { title: "Not me" });
    await settle();
    const [seen, unrelated] = [vi.fn(), vi.fn()];
    b.client.watch(`presence:${id}`, seen);
    for (const topic of [`presence:${other}`, other, id, "task"]) b.client.watch(topic, unrelated);
    b.client.setFocus({ entityId: other, field: null, activity: "viewing" });

    a.client.setFocus({ entityId: id, field: "dueOn", activity: "editing" });
    await eventually(() =>
      expect(b.client.presenceAt(id, "dueOn")).toMatchObject([{ actorId: anna.actor.id }]),
    );
    expect(b.client.presenceAt(id)).toHaveLength(1);
    expect(b.client.presenceAt(id, "title")).toEqual([]);
    // Nothing else on the page has a reason to be drawn again.
    expect(seen).toHaveBeenCalledTimes(1);
    expect(unrelated).not.toHaveBeenCalled();
    expect(b.client.presenceAt(id)).toBe(b.client.presenceAt(id));

    a.goOffline();
    await eventually(() => expect(b.client.presenceAt(id)).toEqual([]));
    a.goOnline();
    // After the connection is back, everyone is where they were.
    await eventually(() => expect(b.client.presenceAt(id, "dueOn")).toHaveLength(1));
  });

  it("shows who has which part of the app open, until they leave or look away", async () => {
    const where = (place: string) => b.client.presenceIn(place).map(({ actorId }) => actorId);
    const there = [anna.actor.id];
    const settings = vi.fn();
    b.client.watch("presence:place:settings", settings);
    a.client.setPlace("finances");
    await eventually(() => expect(where("finances")).toEqual(there));

    a.client.setPlace("payments");
    await eventually(() => expect(where("payments")).toEqual(there));
    expect(where("finances")).toEqual([]);

    // What they look at there comes back together with the place.
    const id = await a.client.create("task", { title: "In between" });
    a.client.setFocus({ entityId: id, field: null, activity: "viewing" });
    await eventually(() => expect(b.client.presenceAt(id)).toHaveLength(1));
    a.client.setAway(true);
    await eventually(() => expect([...where("payments"), ...b.client.presenceAt(id)]).toEqual([]));
    expect(b.client.presence.some(({ actorId }) => actorId === anna.actor.id)).toBe(true);
    a.client.setAway(false);
    await eventually(() => expect(where("payments")).toEqual(there));
    await eventually(() => expect(b.client.presenceAt(id)).toHaveLength(1));

    a.goOffline();
    await eventually(() => expect(where("payments")).toEqual([]));
    a.goOnline();
    await eventually(() => expect(where("payments")).toEqual(there));
    a.client.setFocus(null);
    a.client.setPlace(null);
    await eventually(() => expect(where("payments")).toEqual([]));
    expect(settings).not.toHaveBeenCalled();
  });

  it("goes from one field to the next without a step in between", async () => {
    const id = await a.client.create("task", { title: "Quick" });
    await settle();
    const seen: unknown[] = [];
    const stop = b.client.watch(`presence:${id}`, () =>
      seen.push(b.client.presenceAt(id)[0]?.focus?.field),
    );
    a.client.setFocus({ entityId: id, field: "title", activity: "editing" });
    await eventually(() => expect(b.client.presenceAt(id, "title")).toHaveLength(1));
    a.client.setFocus({ entityId: id, field: null, activity: "viewing" });
    a.client.setFocus({ entityId: id, field: "dueOn", activity: "editing" });
    await eventually(() => expect(b.client.presenceAt(id, "dueOn")).toHaveLength(1));
    stop();
    expect(seen).toEqual(["title", "dueOn"]);
    a.client.setFocus(null);
  });

  it("only tells what has changed", async () => {
    const [one, two] = [
      await a.client.create("task", { title: "One" }),
      await a.client.create("task", { title: "Two" }),
    ];
    await settle();
    const calls = { one: vi.fn(), two: vi.fn(), list: vi.fn(), projects: vi.fn() };
    b.client.watch(one, calls.one);
    b.client.watch(two, calls.two);
    b.client.watch("task", calls.list);
    b.client.watch("project", calls.projects);
    const projects = b.client.list("project");
    await a.client.update("task", one, { title: "Changed" });
    await settle();
    expect(calls.one).toHaveBeenCalled();
    expect(calls.list).toHaveBeenCalled();
    expect(calls.two).not.toHaveBeenCalled();
    expect(calls.projects).not.toHaveBeenCalled();
    expect(b.client.list("project")).toBe(projects);
  });
});

describe("chaos", () => {
  function random(seed: number) {
    let state = seed;
    return (limit: number) => {
      state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
      return Math.floor(state / 65_536) % limit;
    };
  }
  const seeds = process.env.CHAOS_SEEDS?.split(",").map(Number) ?? [1, 2, 3];

  it.each(seeds)(
    "keeps everything linked and the same everywhere (seed %i)",
    async (seed) => {
      const next = random(seed);
      const all = [a, b, await Device.start(workspace.url, anna)];
      const pick = <T>(list: readonly T[]) => list[next(Math.max(list.length, 1))];
      for (let step = 0; step < 250; step++) {
        const device = all[next(3)] as Device;
        const { client } = device;
        const dice = next(100);
        const type = pick([
          "project",
          "task",
          "comment",
          "company",
          "meeting",
          "attendee",
          "contact",
          "document",
          "document",
        ] as const);
        const target = pick(client.list(type ?? "task"));
        if (dice < 7) device.goOffline();
        else if (dice < 20) device.goOnline();
        else if (dice < 24) !device.isOffline && device.loseNextResponse();
        else if (dice < 27) {
          device.crash();
          await device.start();
        } else if (dice < 60) {
          const projectId = pick(client.list("project"))?.id ?? null;
          const companyId = pick(client.list("company"))?.id ?? null;
          const contactId = pick(client.list("contact"))?.id;
          const meetingId = pick(client.list("meeting"))?.id;
          const targetId = pick([...client.list("task"), ...client.list("project")])?.id;
          if (type === "project")
            await client.create(type, {
              name: `P${step}`,
              companyId,
              contactId: contactId ?? null,
            });
          else if (type === "company") await client.create(type, { name: `C${step}` });
          else if (type === "contact") await client.create(type, { name: `K${step}`, companyId });
          else if (type === "meeting") await client.create(type, { title: `M${step}`, projectId });
          else if (type === "document") {
            const parentId = pick(client.list("document"))?.id ?? null;
            await client.create(type, { title: `D${step}`, parentId, projectId });
          } else if (type === "attendee")
            meetingId && contactId && (await client.create(type, { meetingId, contactId }));
          else if (type === "comment")
            targetId && (await client.create(type, { targetId, body: "@Ben and @Anna" }));
          else
            await client.create("task", {
              title: `T${step}`,
              projectId,
              parentId: dice % 2 ? (pick(client.list("task"))?.id ?? null) : null,
              aboutId: companyId,
              assigneeId: ben.actor.id,
            });
        } else if (dice < 76) target && (await client.delete(target.type, target.id));
        else if (dice < 86) {
          const deleted = pick(client.trash);
          if (deleted?.version) await client.restore(deleted.type, deleted.id, deleted.version);
        } else if (dice < 91) {
          const deleted = pick(client.trash);
          if (deleted) await client.erase(deleted.type, deleted.id);
        } else if (dice < 95) {
          const [moved, into] = [pick(client.list("document")), pick(client.list("document"))];
          if (moved) {
            await client.update("document", moved.id, { parentId: into?.id ?? null });
          }
        } else {
          const task = pick(client.list("task"));
          if (task)
            await client.update(
              "task",
              task.id,
              dice % 2
                ? { projectId: pick(client.list("project"))?.id ?? null }
                : { parentId: pick(client.list("task"))?.id ?? null },
            );
        }
        if (dice % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 10));
      }
      for (const device of all) device.goOnline();
      const allowed =
        /was deleted|for good|Only what is in the trash|version does not exist|does not exist|inside itself|a subtask/;
      await eventually(async () => {
        for (const { client } of all) expect(client.pendingCount).toBe(0);
      }, 20_000);
      for (const { client } of all) {
        for (const { mutation, reason } of [...client.rejected]) {
          expect(reason).toMatch(allowed);
          await client.dismissRejected(mutation.id);
        }
      }
      await settle(...all);
      await checkIntegrity();
      const { rows } = await workspace.sql.query(
        `select id, version from entity where deleted_at is null and audience is null order by id`,
      );
      const { rows: trashed } = await workspace.sql.query(
        `select id from entity where deleted_at is not null and deleted_with is null
        and type not in ('notification', 'attendee', 'line_item', 'transcript',
          'opportunity_contact', 'reference') order by id`,
      );
      // Not everybody sees what is private.
      const secret = ["notification", "conversation", "participant", "message"];
      const types = entityTypes.filter((type) => !secret.includes(type));
      for (const { client } of all) {
        const seen = types.flatMap((type) =>
          client.list(type).map(({ id, version }) => ({ id, version })),
        );
        expect(seen.sort((x, y) => x.id.localeCompare(y.id))).toEqual(rows);
        expect(client.trash.map(({ id }) => id).sort()).toEqual(trashed.map(({ id }) => id));
      }
      all[2]?.crash();
    },
    60_000,
  );
});
