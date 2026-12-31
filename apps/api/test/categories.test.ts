import {
  type CategoryKind,
  type CreateData,
  defaultCategories,
  type EntityDataByType,
  type EntityType,
} from "@unite/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let a: Device;
let b: Device;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, anna);
});

afterAll(async () => {
  a.crash();
  b.crash();
  await workspace.stop();
});

const settle = () => haveSettled(workspace, [a, b]);
const dataOf = <T extends EntityType>(id: string, _type: T) =>
  b.client.get(id)?.data as EntityDataByType[T];
const categoryOf = async (id: string) => {
  await settle();
  return dataOf(id, "invoice").categoryId;
};
const newCategory = (title: string, kind: CategoryKind = "income") =>
  a.client.create("category", { title, kind });
/** Past the client, which would have filled in what is left out. */
async function push<T extends EntityType>(type: T, data: CreateData<T>) {
  const entityId = crypto.randomUUID();
  const change = { id: crypto.randomUUID(), op: "create", type, entityId, data };
  const [result] = await workspace.app.get(SyncService).push(anna.actor.id, [change as never]);
  return { entityId, result };
}

it("starts with some, once", async () => {
  await workspace.addMember("human", "Ben");
  await settle();
  const starting = b.client.list("category").map(({ id, data }) => ({ id, ...data }));
  const byId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id);
  expect(starting.toSorted(byId)).toEqual(defaultCategories.toSorted(byId));
});

it("puts a new one at the end of its list, in a colour that is seldom used", async () => {
  const first = await newCategory("Workshops");
  const second = await newCategory("Licences");
  await settle();
  const { entityId: third } = (await push("category", {
    title: "Talks",
    kind: "income",
  })) as { entityId: string };
  await settle();
  const list = b.client
    .list("category")
    .filter(({ data }) => data.kind === "income")
    .toSorted((x, y) => (x.data.position < y.data.position ? -1 : 1));
  expect(list.slice(-3).map(({ id }) => id)).toEqual([first, second, third]);
  expect(list.slice(-3).map(({ data }) => data.color)).toEqual(["yellow", "pink", "green"]);
});

it("goes along from the opportunity to the invoice", async () => {
  const categoryId = await newCategory("Consulting");
  const opportunityId = await a.client.create("opportunity", { name: "Website", categoryId });
  for (const make of [
    async <T extends EntityType>(type: T, data: CreateData<T>) => a.client.create(type, data),
    async <T extends EntityType>(type: T, data: CreateData<T>) => (await push(type, data)).entityId,
  ]) {
    await settle();
    const proposalId = await make("proposal", { title: "Website", opportunityId });
    expect(await categoryOf(proposalId)).toBe(categoryId);
    const incomeId = await make("income", {
      title: "First part",
      amount: 100,
      dueOn: "2026-01-01",
      proposalId,
    });
    expect(await categoryOf(incomeId)).toBe(categoryId);
    expect(await categoryOf(await make("invoice", { title: "First part", incomeId }))).toBe(
      categoryId,
    );
    // Whoever has said that there is none means it.
    const without = await make("invoice", { title: "Else", proposalId, categoryId: null });
    expect(await categoryOf(without)).toBe(null);
  }
});

it("takes over the category of what comes again and again", async () => {
  const categoryId = await newCategory("Servers", "expense");
  const common = { title: "Servers", amount: 100, dueOn: "2026-01-01" };
  const forecast = await a.client.create("expense", {
    ...common,
    categoryId,
    rhythm: "monthly",
    isForecast: true,
  });
  const bill = { ...common, recurringId: forecast, recurringOn: "2026-02-01" };
  expect(await categoryOf(await a.client.create("expense", bill))).toBe(categoryId);
});

it("keeps income and expenses apart", async () => {
  const categoryId = await newCategory("Rooms", "expense");
  await settle();
  const income = { title: "Rooms", amount: 1, dueOn: "2026-01-01", categoryId };
  expect((await push("income", income)).result).toMatchObject({
    status: "rejected",
    reason: "categoryId has to be a category of the kind income",
  });
  expect((await push("expense", income)).result?.status).toBe("applied");
  const service = workspace.app.get(SyncService);
  const change = { id: crypto.randomUUID(), op: "update", type: "category", entityId: categoryId };
  const [refused] = await service.push(anna.actor.id, [
    { ...change, data: { kind: "income" } } as never,
  ]);
  expect(refused?.status).toBe("rejected");
});

it("can be changed on an issued invoice, and on a sent proposal without another version", async () => {
  const categoryId = await newCategory("Design");
  await a.client.update("settings", (a.client.list("settings")[0] as { id: string }).id, {
    companyName: "Studio Example",
    companyAddress: "Example street 1\n1010 Vienna",
    vatId: "ATU12345678",
    iban: "AT611904300234573201",
  });
  const companyId = await a.client.create("company", {
    name: "Example Press",
    address: "Example street 2\n1010 Vienna",
    country: "AT",
  });
  const invoiceId = await a.client.create("invoice", {
    title: "Design",
    companyId,
    servedFrom: "2026-01-01",
  });
  await a.client.create("line_item", { invoiceId, title: "Design", unitPrice: 100 });
  await a.client.update("invoice", invoiceId, { status: "issued" });
  await settle();
  expect(dataOf(invoiceId, "invoice").number).toBeTruthy();
  await a.client.update("invoice", invoiceId, { categoryId });
  expect(await categoryOf(invoiceId)).toBe(categoryId);

  const proposalId = await a.client.create("proposal", { title: "Design" });
  await a.client.update("proposal", proposalId, { status: "sent" });
  await a.client.update("proposal", proposalId, { categoryId });
  await settle();
  expect(dataOf(proposalId, "proposal")).toMatchObject({
    categoryId,
    status: "sent",
    version: "1.0",
  });
});
