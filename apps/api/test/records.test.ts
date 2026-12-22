import type { EntityDataByType, EntityType, EntityVersion } from "@unite/contracts";
import { comparePositions, SETTINGS_ID } from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
const dataOf = <T extends EntityType>({ client }: Device, _type: T, id: string) =>
  client.get(id)?.data as EntityDataByType[T] | undefined;
const history = async (id: string) => {
  const headers = { authorization: `Bearer ${anna.token}` };
  const response = await fetch(`${workspace.url}/api/entities/${id}/history`, { headers });
  return (await response.json()) as EntityVersion[];
};
async function refusal(device: Device) {
  await eventually(() => expect(device.client.rejected).toHaveLength(1));
  const [rejected] = device.client.rejected;
  await device.client.dismissRejected(rejected?.mutation.id ?? "");
  return rejected?.reason;
}

describe("comments", () => {
  it("make threads of one level, all about the same thing", async () => {
    const targetId = await a.client.create("task", { title: "Paint" });
    const other = await a.client.create("task", { title: "Another one" });
    const root = await a.client.create("comment", { targetId, body: "Blue?" });
    await settle();
    const answer = await b.client.create("comment", { targetId, parentId: root, body: "Green" });
    // An answer to an answer, from a program that got the task wrong as well.
    const deeper = await b.client.create("comment", {
      targetId: other,
      parentId: answer,
      body: "Or red",
    });
    await settle();
    expect(dataOf(a, "comment", answer)).toMatchObject({ targetId, parentId: root });
    expect(dataOf(a, "comment", deeper)).toMatchObject({ targetId, parentId: root });
    await expect(
      workspace.sql.query("update comment set parent_id = $1 where id = $2", [answer, deeper]),
    ).rejects.toThrow("cannot be answered");
    await expect(
      workspace.sql.query("update comment set target_id = $1 where id = $2", [other, answer]),
    ).rejects.toThrow("comment_thread");

    // The thread goes and comes as a whole.
    await a.client.delete("comment", root);
    await settle();
    expect([root, answer, deeper].map((id) => b.client.get(id))).toEqual(Array(3).fill(undefined));
    await b.client.restore("comment", root, 2);
    await settle();
    expect(a.client.get(answer) && a.client.get(deeper)).toBeDefined();
    await a.client.delete("comment", root);
    await a.client.erase("comment", root);
    await settle();
    const { rows } = await workspace.sql.query("select from comment where target_id = $1", [
      targetId,
    ]);
    expect(rows).toHaveLength(0);
  });

  it("can be settled as a thread, and opened again", async () => {
    const targetId = await a.client.create("task", { title: "Decide" });
    const root = await a.client.create("comment", { targetId, body: "Which one?" });
    const parentId = root;
    const answer = await a.client.create("comment", { targetId, parentId, body: "That one" });
    const resolvedAt = new Date().toISOString();
    await a.client.update("comment", root, { resolvedAt });
    await settle();
    expect(dataOf(b, "comment", root)).toMatchObject({ resolvedAt, body: "Which one?" });
    expect((await history(root))[0]?.changes).toMatchObject([{ fields: ["resolvedAt"] }]);
    await b.client.update("comment", root, { resolvedAt: null });
    await settle();
    expect(dataOf(a, "comment", root)?.resolvedAt).toBeNull();
    await a.client.update("comment", answer, { resolvedAt });
    expect(await refusal(a)).toContain("Only a whole thread");
  });

  it("mean the person, whatever they are called by the time it is sent", async () => {
    const eva = await workspace.addMember("human", "Eva");
    const phone = await Device.start(workspace.url, eva);
    const targetId = await a.client.create("task", { title: "Ask Eva" });
    await settle();
    await eventually(() => expect(a.client.actors.some(({ name }) => name === "Eva")).toBe(true));
    a.goOffline();
    const id = await a.client.create("comment", { targetId, body: "@Eva, what do you think?" });
    const mentions = [{ actorId: eva.actor.id, name: "Eva" }];
    expect(dataOf(a, "comment", id)?.mentions).toEqual(mentions);
    // Meanwhile, she gets another name and somebody else has hers.
    await workspace.sql.query("update actor set name = 'Eva Huber' where id = $1", [eva.actor.id]);
    const second = await workspace.addMember("human", "Eva");
    a.goOnline();
    await settle(a, b, phone);
    expect(dataOf(b, "comment", id)?.mentions).toEqual(mentions);
    const news = async (person: Member) =>
      (
        await workspace.sql.query("select reason from notification where recipient_id = $1", [
          person.actor.id,
        ])
      ).rows;
    expect(await news(eva)).toEqual([{ reason: "mentioned" }]);

    // Editing the text does not call the other one, and does not call her twice.
    await eventually(() =>
      expect(b.client.actors.filter(({ name }) => name.startsWith("Eva"))).toHaveLength(2),
    );
    await b.client.update("comment", id, { body: "@Eva, what do you really think?" });
    await settle();
    expect(dataOf(a, "comment", id)?.mentions).toEqual(mentions);
    expect(await news(second)).toEqual([]);
    expect(await news(eva)).toHaveLength(1);
    await b.client.update("comment", id, { body: "Never mind" });
    await settle();
    expect(dataOf(a, "comment", id)?.mentions).toEqual([]);
    // Going back brings back who was meant.
    await b.client.restore("comment", id, 1);
    await settle();
    expect(dataOf(a, "comment", id)?.mentions).toEqual(mentions);
    phone.crash();
  });
});

describe("links", () => {
  it("lead from a document to its company, and from a meeting to its opportunity", async () => {
    const companyId = await a.client.create("company", { name: "Example Ltd" });
    const opportunityId = await a.client.create("opportunity", { name: "Website" });
    const documentId = await a.client.create("document", { title: "Contract", companyId });
    const meetingId = await a.client.create("meeting", { title: "Kick-off", opportunityId });
    await settle();
    await a.client.delete("company", companyId);
    await a.client.erase("company", companyId);
    await a.client.delete("opportunity", opportunityId);
    await a.client.erase("opportunity", opportunityId);
    await settle();
    for (const device of [a, b]) {
      expect(dataOf(device, "document", documentId)).toMatchObject({ companyId: null });
      expect(dataOf(device, "meeting", meetingId)).toMatchObject({ opportunityId: null });
    }
  });
});

describe("recurring payments", () => {
  it("keep what was really paid when the plan is gone", async () => {
    const recurringId = await a.client.create("recurring_payment", {
      title: "Rent",
      direction: "out",
      amount: 100_000,
      rhythm: "monthly",
      startsOn: "2026-01-31",
    });
    const payment = { title: "Rent", direction: "out", amount: 1, dueOn: "2026-02-28" } as const;
    const id = await a.client.create("payment", {
      ...payment,
      recurringId,
      recurringOn: "2026-02-28",
    });
    await settle();
    await a.client.delete("recurring_payment", recurringId);
    await a.client.erase("recurring_payment", recurringId);
    await settle();
    expect(dataOf(b, "payment", id)).toMatchObject({ recurringId: null, amount: 1 });
    // Without the date nobody would know what it replaces.
    const again = await a.client.create("recurring_payment", {
      title: "Rent",
      direction: "out",
      amount: 1,
      rhythm: "yearly",
      startsOn: "2026-01-01",
    });
    await a.client.create("payment", { ...payment, recurringId: again });
    expect(await refusal(a)).toContain("recurringOn is missing");
  });
});

describe("proposals", () => {
  const numberOf = (id: string) => dataOf(a, "proposal", id)?.number ?? 0;
  const make = ({ client }: Device) => client.create("proposal", { title: "Offer" });

  it("get their numbers from the server, one after the other", async () => {
    const first = await make(a);
    await settle();
    a.goOffline();
    b.goOffline();
    const offline = [await make(a), await make(b), await make(a), await make(b)];
    expect(dataOf(a, "proposal", offline[0] ?? "")?.number).toBeNull();
    a.loseNextResponse();
    a.client.requestSync();
    await eventually(() => expect(a.isOffline).toBe(true));
    a.goOnline();
    b.goOnline();
    await settle();
    const start = numberOf(first);
    const numbers = offline.map(numberOf).sort((x, y) => x - y);
    expect(numbers).toEqual([1, 2, 3, 4].map((each) => start + each));
    expect(a.client.settings.nextProposalNumber).toBe(start + 5);

    // Never used twice, and going back to an old version does not touch it.
    const last = offline.find((id) => numberOf(id) === start + 4) ?? "";
    await a.client.update("proposal", first, { title: "Better offer", discount: 12.5 });
    await a.client.restore("proposal", first, 1);
    await a.client.delete("proposal", last);
    await a.client.erase("proposal", last);
    const next = await make(a);
    await settle();
    expect(numberOf(next)).toBe(start + 5);
    expect(dataOf(b, "proposal", first)).toMatchObject({ number: start, discount: 0 });
    // Counting does not fill the history of the settings.
    expect(await history(SETTINGS_ID)).toHaveLength(1);
  });

  it("take no number from anybody else", async () => {
    const id = crypto.randomUUID();
    const response = await fetch(`${workspace.url}/api/sync/push`, {
      method: "POST",
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        mutations: [
          {
            id: crypto.randomUUID(),
            op: "create",
            type: "proposal",
            entityId: id,
            data: { title: "Mine", number: 1 },
          },
        ],
      }),
    });
    expect(await response.json()).toMatchObject({ results: [{ status: "rejected" }] });
  });

  it("go on where somebody wants them to, and step over what is taken", async () => {
    await a.client.update("settings", SETTINGS_ID, { nextProposalNumber: 2027_001 });
    const id = await make(a);
    await settle();
    expect(numberOf(id)).toBe(2027_001);
    await a.client.update("settings", SETTINGS_ID, { nextProposalNumber: 1 });
    const others = [await make(a), await make(a)];
    await settle();
    const all = a.client.list("proposal").map(({ data }) => data.number);
    expect(new Set(all).size).toBe(all.length);
    expect(others.every((each) => numberOf(each) > 0 && numberOf(each) < 2027_001)).toBe(true);
  });
});

describe("settings", () => {
  it("exist once, apply at once, and cannot be deleted", async () => {
    expect(a.client.list("settings")).toMatchObject([{ id: SETTINGS_ID }]);
    expect(a.client.settings).toMatchObject({ currency: "EUR", taxRate: 20 });
    const proposalId = await a.client.create("proposal", { title: "Offer" });
    await settle();
    await a.client.update("settings", SETTINGS_ID, { currency: "CHF", taxRate: 8.1 });
    const first = await a.client.create("line_item", { proposalId, title: "One" });
    const second = await a.client.create("line_item", { proposalId, title: "Two", taxRate: 0 });
    await settle();
    expect(b.client.settings).toMatchObject({ currency: "CHF", taxRate: 8.1 });
    expect(dataOf(b, "line_item", first)?.taxRate).toBe(8.1);
    expect(dataOf(b, "line_item", second)?.taxRate).toBe(0);

    await a.client.delete("settings", SETTINGS_ID);
    expect(await refusal(a)).toBe("The settings cannot be deleted");
    expect(a.client.settings.currency).toBe("CHF");
    await expect(
      workspace.sql.query("insert into settings values (gen_random_uuid(), 'EUR', 20, 1)"),
    ).rejects.toThrow();
  });
});

describe("the order of tasks", () => {
  const orderOf = ({ client }: Device, ids: string[]) =>
    client
      .list("task")
      .filter(({ id }) => ids.includes(id))
      .toSorted(comparePositions)
      .map(({ id }) => ids.indexOf(id));

  it("is that of adding, until somebody moves something", async () => {
    const ids: string[] = [];
    for (let index = 0; index < 5; index++) {
      ids.push(await (index % 2 ? a : b).client.create("task", { title: `T${index}` }));
      await settle();
    }
    expect(orderOf(a, ids)).toEqual([0, 1, 2, 3, 4]);
    const move = ({ client }: Device, from: number, after: number | null) =>
      client.move(
        "task",
        ids[from] ?? "",
        after === null ? null : (ids[after] ?? ""),
        client.list("task"),
      );
    await move(a, 4, 0);
    await settle();
    expect(orderOf(b, ids)).toEqual([0, 4, 1, 2, 3]);
    // Two people move different things to the same place without a connection.
    a.goOffline();
    b.goOffline();
    await move(a, 3, 0);
    await move(b, 2, 0);
    await a.client.update("task", ids[3] ?? "", { title: "Renamed" });
    a.goOnline();
    b.goOnline();
    await settle();
    const order = orderOf(a, ids);
    expect(orderOf(b, ids)).toEqual(order);
    expect(order[0]).toBe(0);
    expect(order.slice(1, 3).sort()).toEqual([2, 3]);
    expect(order.slice(3)).toEqual([4, 1]);
    // The database agrees, whatever language it speaks.
    const { rows } = await workspace.sql.query(
      "select id from task where id = any($1) order by position, id",
      [ids],
    );
    expect(rows.map(({ id }) => ids.indexOf(id))).toEqual(order);
  });
});
