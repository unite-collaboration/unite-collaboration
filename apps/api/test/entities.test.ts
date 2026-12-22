import { randomUUID } from "node:crypto";
import {
  allRelations,
  type CreateData,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  type PullResponse,
} from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let a: Device;
let b: Device;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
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
}

const shown = (device: Device, id: string) => device.client.get(id) !== undefined;

describe("every type", () => {
  it("arrives on other devices with all its fields, also when it was made offline", async () => {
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
    await make("task", { title: "Call", projectId, aboutId: contactId, dueOn: "2026-02-01" });
    await make("document", { title: "Notes", companyId, contactId, projectId });
    const meetingId = await make("meeting", {
      title: "Kick-off",
      startsAt: "2026-02-03T10:00:00+01:00",
      endsAt: "2026-02-03T10:00:00.000Z",
      companyId,
      opportunityId,
      projectId,
    });
    await make("attendee", { meetingId, contactId });
    await make("attendee", { meetingId, actorId: ben.actor.id });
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
    const recurringId = await make("recurring_payment", {
      title: "Hosting",
      direction: "out",
      amount: 1_900,
      rhythm: "monthly",
      startsOn: "2026-01-31",
      endsOn: "2026-12-31",
      companyId,
      contactId,
      projectId,
      proposalId,
    });
    await make("payment", {
      title: "Hosting, with more storage",
      direction: "out",
      amount: 2_500,
      dueOn: "2026-02-28",
      recurringId,
      recurringOn: "2026-02-28",
    });
    await make("payment", {
      title: "First half",
      direction: "in",
      amount: 750_000,
      dueOn: "2026-05-01",
      proposalId,
      projectId,
      companyId,
      contactId,
    });
    await make("balance", { on: "2026-01-01", amount: -4_200 });
    const parentId = await make("comment", {
      targetId: opportunityId,
      body: "@Ben, looks good?",
      resolvedAt: "2026-02-03T10:00:00.000Z",
    });
    await make("comment", { targetId: opportunityId, parentId, body: "Yes" });
    const conversationId = await make("conversation", { name: "Website" });
    await make("participant", { conversationId, actorId: ben.actor.id });
    const replyToId = await make("message", { conversationId, body: "Hello @Ben" });
    await make("message", { conversationId, body: "Are you there?", replyToId });
    // Only the server can count.
    const local = ids.map((id) =>
      id === proposalId ? { ...client.get(id)?.data, number: 1 } : client.get(id)?.data,
    );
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
    const money = { direction: "in", amount: 100, contactId } as const;
    const paymentId = await client.create("payment", {
      ...money,
      title: "Lesson",
      dueOn: "2026-05-01",
    });
    const ids = [
      paymentId,
      await client.create("project", { name: "Lessons", contactId }),
      await client.create("document", { title: "Notes", contactId }),
      await client.create("opportunity", { name: "More lessons", contactId }),
      await client.create("proposal", { title: "Offer", contactId }),
      await client.create("recurring_payment", {
        ...money,
        title: "Lessons",
        rhythm: "monthly",
        startsOn: "2026-05-01",
      }),
    ];
    const taskId = await client.create("task", { title: "Remind her", aboutId: paymentId });
    await settle();
    expect(b.client.get(contactId)?.data).toMatchObject({ companyId: null });
    expect(b.client.get(taskId)?.data).toMatchObject({ aboutId: paymentId });

    await client.delete("contact", contactId);
    await settle();
    // In the trash, the link is only not shown. It works again when she is back.
    for (const id of ids) expect(b.client.get(id)?.data).toMatchObject({ contactId });
    await client.erase("contact", contactId);
    await settle();
    for (const id of ids) expect(b.client.get(id)?.data).toMatchObject({ contactId: null });

    await client.delete("payment", paymentId);
    await client.erase("payment", paymentId);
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
  const paymentId = await client.create("payment", {
    title: "Van",
    direction: "out",
    amount: 9_900,
    dueOn: "2026-05-01",
    projectId,
  });
  await settle();
  return { companyId, projectId, taskId, commentId, documentId, paymentId };
}

describe("the database itself", () => {
  it("refuses rows and links of the wrong type", async () => {
    const { client } = a;
    const taskId = await client.create("task", { title: "Task" });
    const ids: Partial<Record<EntityType, string>> = { task: taskId };
    ids.company = await client.create("company", { name: "Example Ltd" });
    ids.document = await client.create("document", { title: "Document" });
    ids.comment = await client.create("comment", { targetId: taskId, body: "Comment" });
    ids.balance = await client.create("balance", { on: "2026-01-01", amount: 1 });
    await settle(a);
    const { sql } = workspace;
    for (const type of entityTypes) {
      const wrong = type === "balance" ? taskId : ids.balance;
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
      sql.query("update task set about_id = $1 where id = $2", [ids.balance, taskId]),
    ).rejects.toThrow("about_id cannot be a balance");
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
    await a.client.update("task", taskId, { status: "done" });
    await a.client.update("opportunity", dealId, { stage: "lost" });
    const [task, deal] = [closedAt(a, taskId), closedAt(a, dealId)];
    expect(task && deal).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    a.goOnline();
    await settle();
    for (const device of [a, b]) {
      expect([closedAt(device, taskId), closedAt(device, dealId)]).toEqual([task, deal]);
    }
    // Other changes do not move it, and opening it again removes it.
    await b.client.update("task", taskId, { notes: "Reached them" });
    await b.client.update("opportunity", dealId, { stage: "negotiation" });
    await settle();
    expect([closedAt(a, taskId), closedAt(a, dealId)]).toEqual([task, null]);
  });

  it("does not contradict itself when two change the status at once", async () => {
    const id = await a.client.create("task", { title: "Both" });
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
      closedAt: "2100-01-01T00:00:00Z",
    });
    await settle();
    expect(Date.parse(closedAt(b, id) ?? "")).toBeLessThanOrEqual(Date.now());
  });
});

describe("a new version of the app", () => {
  it("loads what it did not know about before, and works without a connection until then", async () => {
    const id = await a.client.create("task", { title: "Before", status: "next" });
    const gone = await a.client.create("task", { title: "Gone" });
    await settle();
    const store = (device: Device) =>
      (device.client as unknown as { store: { db: { get: Get; put: Put } } }).store.db;
    type Get = (store: string, key: string) => Promise<Record<string, unknown>>;
    type Put = (store: string, value: unknown, key?: string) => Promise<void>;
    // As if stored by a version that had no due dates.
    const old = (await store(a).get("entities", id)) as { data: Record<string, unknown> };
    delete old.data.dueOn;
    await store(a).put("entities", old);
    await store(a).put(
      "state",
      { ...(await store(a).get("state", "state")), shape: "old" },
      "state",
    );
    a.goOffline();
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
      [all.companyId, all.documentId, all.paymentId],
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
      for (const id of [all.taskId, all.documentId, all.paymentId]) {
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
          else if (type === "attendee")
            meetingId && contactId && (await client.create(type, { meetingId, contactId }));
          else if (type === "comment")
            targetId && (await client.create(type, { targetId, body: "@Ben and @Anna" }));
          else
            await client.create("task", {
              title: `T${step}`,
              projectId,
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
        } else {
          const task = pick(client.list("task"));
          if (task)
            await client.update("task", task.id, {
              projectId: pick(client.list("project"))?.id ?? null,
            });
        }
        if (dice % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 10));
      }
      for (const device of all) device.goOnline();
      const allowed =
        /was deleted|for good|Only what is in the trash|version does not exist|does not exist/;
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
        `select id, version from entity where deleted_at is null and type <> 'notification' order by id`,
      );
      const { rows: trashed } = await workspace.sql.query(
        `select id from entity where deleted_at is not null and deleted_with is null
        and type not in ('notification', 'attendee', 'line_item', 'balance') order by id`,
      );
      const types = entityTypes.filter((type) => type !== "notification");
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
