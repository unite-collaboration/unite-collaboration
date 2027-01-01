import type { EntityDataByType, EntityType, IssuedInvoice, PdfPages } from "@unite/contracts";
import { entityDefinitions, invoiceNumber, SETTINGS_ID } from "@unite/contracts";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { AssetsService } from "../src/assets/assets.service.js";
import { BuiltInService } from "../src/assets/built-in.service.js";
import { ContextService } from "../src/assets/context.service.js";
import type { PlainBlock } from "../src/documents/markdown.js";
import { toXml } from "../src/invoices/xml.js";
import { dayOf } from "../src/sync/invoices.js";
import { SyncService } from "../src/sync/sync.service.js";
import { Device, eventually, haveSettled, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let a: Device;
let b: Device;
let companyId: string;
const today = dayOf(new Date());

const complete = {
  companyName: "Example Ltd",
  companyAddress: "Ringstraße 1, 1010 Wien",
  vatId: "ATU12345678",
  iban: "AT61 1904 3002 3457 3201",
};

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, await workspace.addMember("human", "Ben"));
  companyId = await a.client.create("company", {
    name: "Customer Ltd",
    address: "Hauptplatz 2, 8010 Graz",
    vatId: "ATU87654321",
  });
});

beforeEach(async () => {
  await a.client.update("settings", SETTINGS_ID, complete);
});

afterAll(async () => {
  a.crash();
  b.crash();
  await workspace.stop();
});

const settle = () => haveSettled(workspace, [a, b]);
const dataOf = <T extends EntityType>(_type: T, id: string, { client } = b) =>
  client.get(id)?.data as EntityDataByType[T];
async function refusal() {
  await eventually(() => expect(a.client.rejected).toHaveLength(1));
  const [rejected] = a.client.rejected;
  await a.client.dismissRejected(rejected?.mutation.id ?? "");
  return rejected?.reason;
}

type Given = Partial<EntityDataByType["invoice"]>;
async function write(data: Given = {}, price = 100_000) {
  const id = await a.client.create("invoice", {
    title: "Website",
    companyId,
    servedFrom: "2026-05-01",
    ...(data as object),
  });
  const itemId = await a.client.create("line_item", {
    invoiceId: id,
    title: "Design",
    quantity: 1,
    unitPrice: price,
  });
  await settle();
  return { id, itemId };
}
async function issue(data?: Given, price?: number) {
  const made = await write(data, price);
  await a.client.update("invoice", made.id, { status: "issued" });
  await settle();
  expect(a.client.rejected).toEqual([]);
  return made;
}
const countOf = (id: string) => Number(dataOf("invoice", id).number?.split("-")[1]);
const cancellationOf = (id: string) =>
  b.client.list("invoice").find(({ data }) => data.cancelsId === id);

it("numbers invoices without gaps when they are issued, and keeps what they say", async () => {
  const { id: later } = await write();
  const { id: first } = await issue();
  expect(dataOf("invoice", later)).toMatchObject({ number: null, issuedOn: null, issued: null });
  const invoice = dataOf("invoice", first);
  expect(invoice).toMatchObject({
    number: invoiceNumber("{year}-", today, countOf(first)),
    issuedOn: today,
    issued: {
      seller: { name: "Example Ltd", vatId: "ATU12345678", iban: "AT611904300234573201" },
      buyer: { name: "Customer Ltd", isCompany: true },
      net: 100_000,
      taxes: [{ rate: 20, net: 100_000, tax: 20_000 }],
      gross: 120_000,
      payable: 120_000,
    },
  });
  // Two at once, and one that is refused in between.
  const { id: broken } = await write({ servedFrom: null });
  const { id: second } = await write();
  await Promise.all([
    b.client.update("invoice", second, { status: "issued" }),
    a.client.update("invoice", broken, { status: "issued" }),
    a.client.update("invoice", later, { status: "issued" }),
  ]);
  expect(await refusal()).toContain("servedFrom");
  await settle();
  expect([countOf(second), countOf(later)].sort((x, y) => x - y)).toEqual([
    countOf(first) + 1,
    countOf(first) + 2,
  ]);

  await a.client.update("company", companyId, { name: "Renamed Ltd" });
  await settle();
  expect(dataOf("invoice", first).issued?.buyer.name).toBe("Customer Ltd");
  await a.client.update("company", companyId, { name: "Customer Ltd" });
});

it("says what is missing before it issues anything", async () => {
  await a.client.update("settings", SETTINGS_ID, { iban: "", vatId: "" });
  const { id } = await write({ companyId: null, servedFrom: null }, 0);
  await a.client.update("invoice", id, { status: "issued" });
  const reason = await refusal();
  for (const part of ["iban", "vatId", "companyId", "servedFrom", "adds up to nothing"]) {
    expect(reason).toContain(part);
  }
  await settle();
  expect(dataOf("invoice", id)).toMatchObject({ status: "draft", number: null });
});

it("never changes, loses or brings back what was issued", async () => {
  const { id, itemId } = await issue();
  const before = dataOf("invoice", id);
  const { client } = a;
  const attempts: [() => Promise<unknown>, string][] = [
    [() => client.update("invoice", id, { title: "Another one" }), "title cannot change"],
    [() => client.update("invoice", id, { discount: 10 }), "discount cannot change"],
    [() => client.update("invoice", id, { status: "draft" }), "cannot become a draft"],
    [() => client.update("line_item", itemId, { unitPrice: 1 }), "issued already"],
    [() => client.delete("line_item", itemId), "issued already"],
    [() => client.create("line_item", { invoiceId: id, title: "More" }), "issued already"],
    [() => client.delete("invoice", id), "kept for 7 years"],
    [() => client.restore("invoice", id, 1), "stays as it is"],
  ];
  for (const [attempt, reason] of attempts) {
    await attempt();
    expect(await refusal()).toContain(reason);
  }
  await settle();
  expect(dataOf("invoice", id)).toEqual(before);
  expect(dataOf("line_item", itemId)).toMatchObject({ unitPrice: 100_000 });

  // What happens to it is no part of it.
  const projectId = await client.create("project", { name: "Website" });
  await client.update("invoice", id, { sentOn: today, projectId });
  await client.update("invoice", id, {
    status: "paid",
    payments: [{ on: today, amount: 120_000 }],
  });
  await settle();
  expect(client.rejected).toEqual([]);
  expect(dataOf("invoice", id)).toMatchObject({ status: "paid", projectId, issued: before.issued });

  // The customer can go. The invoice still says who it was.
  const contactId = await client.create("contact", { name: "Mia", address: "Weg 1, 1010 Wien" });
  const { id: hers } = await issue({ companyId: null, contactId });
  await client.delete("contact", contactId);
  await client.erase("contact", contactId);
  await settle();
  expect(dataOf("invoice", hers)).toMatchObject({
    contactId: null,
    issued: { buyer: { name: "Mia", isCompany: false } },
  });
});

it("is paid as soon as all of it has arrived", async () => {
  const { id } = await issue();
  await a.client.update("invoice", id, { payments: [{ on: today, amount: 50_000 }] });
  await settle();
  expect(dataOf("invoice", id).status).toBe("issued");
  const both = [50_000, 70_000].map((amount) => ({ on: today, amount }));
  await a.client.update("invoice", id, { payments: both });
  await settle();
  expect(dataOf("invoice", id)).toMatchObject({ status: "paid", payments: both });

  // If somebody only says so, it has arrived today.
  const { id: other } = await issue();
  await a.client.update("invoice", other, { status: "paid" });
  await settle();
  expect(dataOf("invoice", other).payments).toEqual([{ on: today, amount: 120_000 }]);

  // To take that back is possible. What led to the invoice stays as it is.
  await a.client.undo();
  await a.client.undo();
  await settle();
  expect(a.client.rejected).toEqual([]);
  expect(dataOf("invoice", other)).toMatchObject({ status: "issued", title: "Website" });
  expect(a.client.list("line_item").some(({ data }) => data.invoiceId === other)).toBe(true);
});

it("cancels an invoice with another one that has its own number", async () => {
  const { id } = await issue();
  await a.client.update("invoice", id, { status: "cancelled" });
  await settle();
  const cancellation = cancellationOf(id);
  const { number } = dataOf("invoice", id);
  expect(cancellation?.data).toMatchObject({
    kind: "cancellation",
    number: invoiceNumber("{year}-", today, countOf(id) + 1),
    issued: { gross: -120_000, payable: -120_000, cancels: { number, issuedOn: today } },
  });
  await a.client.update("invoice", id, { status: "issued" });
  expect(await refusal()).toContain("stays cancelled");
  await a.client.update("invoice", cancellation?.id ?? "", { status: "cancelled" });
  expect(await refusal()).toContain("only takes back");
  const { id: draft } = await write();
  await a.client.update("invoice", draft, { status: "cancelled" });
  expect(await refusal()).toContain("Delete it instead");
  await a.client.delete("invoice", draft);
  await settle();
  expect(a.client.rejected).toEqual([]);
});

it("deducts what was paid in advance, with its tax", async () => {
  const { id: finalId, itemId } = await write();
  const { id: advance } = await write({ kind: "advance", finalId, servedFrom: null }, 30_000);
  await a.client.update("invoice", finalId, { status: "issued" });
  expect(await refusal()).toContain("has not been issued yet");
  await a.client.update("invoice", advance, { status: "issued" });
  await a.client.update("invoice", finalId, { status: "issued" });
  await settle();
  const { number } = dataOf("invoice", advance);
  expect(dataOf("invoice", finalId).issued).toMatchObject({
    gross: 120_000,
    advances: [{ number, net: 30_000, gross: 36_000 }],
    payable: 84_000,
  });
  // As long as the final invoice says that it was deducted, it has to stay.
  await a.client.update("invoice", advance, { status: "cancelled" });
  expect(await refusal()).toContain("Cancel that one first");
  await a.client.update("invoice", finalId, { status: "cancelled" });
  await settle();
  expect(dataOf("invoice", advance)).toMatchObject({ status: "issued", finalId: null });
  expect(dataOf("line_item", itemId)).toMatchObject({ invoiceId: finalId });
});

it("starts to count anew each year, unless somebody has set the counter", async () => {
  const { id } = await issue();
  const { sql } = workspace;
  const year = Number(today.slice(0, 4));
  // As if all of them were from last year.
  await sql.query(
    "update invoice set issued_on = issued_on - interval '1 year', number = replace(number, $1, $2) where number is not null",
    [`${year}-`, `${year - 1}-`],
  );
  const { id: next } = await issue();
  expect(dataOf("invoice", next).number).toBe(`${year}-001`);
  await a.client.update("settings", SETTINGS_ID, { nextInvoiceNumber: 40 });
  const { id: after } = await issue();
  expect(dataOf("invoice", after).number).toBe(`${year}-040`);

  // After seven full years, it can go.
  await a.client.delete("invoice", id);
  expect(await refusal()).toContain("kept for 7 years");
  await sql.query("update invoice set issued_on = $1 where id = $2", [`${year - 8}-12-31`, id]);
  await a.client.delete("invoice", id);
  await settle();
  expect(a.client.rejected).toEqual([]);
  expect(b.client.get(id)?.deleted ?? true).toBe(true);
});

it("knows what an invoice usually is for a customer", async () => {
  const german = await a.client.create("company", { name: "GmbH", country: "DE" });
  const swiss = await a.client.create("company", { name: "AG", country: "CH" });
  const caseOf = async (companyId: string) => {
    const id = await a.client.create("invoice", { title: "x", companyId });
    const local = dataOf("invoice", id, a);
    await settle();
    expect(dataOf("invoice", id)).toEqual(local);
    return local.taxCase;
  };
  expect(await caseOf(companyId)).toBe("standard");
  expect(await caseOf(german)).toBe("reverse_charge");
  expect(await caseOf(swiss)).toBe("outside");
  await a.client.update("settings", SETTINGS_ID, { smallBusiness: true });
  expect(await caseOf(german)).toBe("small_business");
  await a.client.update("settings", SETTINGS_ID, { smallBusiness: false });
});

it("follows the customer with the tax, unless somebody has said otherwise", async () => {
  const german = await a.client.create("company", { name: "GmbH", country: "DE" });
  const id = await a.client.create("invoice", { title: "x" });
  await settle();
  expect(dataOf("invoice", id).taxCase).toBe("standard");
  await a.client.update("invoice", id, { companyId: german });
  await settle();
  expect(dataOf("invoice", id).taxCase).toBe("reverse_charge");
  await a.client.update("invoice", id, { companyId, taxCase: "outside" });
  await settle();
  expect(dataOf("invoice", id).taxCase).toBe("outside");
});

it("wants to know which date an invoice is for", async () => {
  const data = { title: "Care", amount: 1_200, tax: 200, dueOn: "2026-01-01" };
  const monthly = await a.client.create("income", { ...data, rhythm: "monthly" });
  const once = await a.client.create("income", data);
  const { id } = await write();
  await a.client.update("invoice", id, { incomeId: monthly });
  expect(await refusal()).toContain("incomeOn");
  await a.client.update("invoice", id, { incomeId: monthly, incomeOn: "2026-02-01" });
  await settle();
  expect(dataOf("invoice", id).incomeOn).toBe("2026-02-01");
  await a.client.update("invoice", id, { incomeId: once });
  await settle();
  expect(dataOf("invoice", id).incomeOn).toBeNull();
});

it("knows that it is paid, also if it was a draft before or nothing is left to pay", async () => {
  const { id } = await write();
  await a.client.update("invoice", id, { status: "paid" });
  await settle();
  expect(dataOf("invoice", id)).toMatchObject({
    status: "paid",
    payments: [{ on: today, amount: 120_000 }],
  });

  const advance = await write({ kind: "advance" });
  await a.client.update("invoice", advance.id, { status: "issued" });
  const final = await write();
  await a.client.update("invoice", advance.id, { finalId: final.id });
  await a.client.update("invoice", final.id, { status: "issued" });
  await settle();
  expect(a.client.rejected).toEqual([]);
  expect(dataOf("invoice", final.id)).toMatchObject({ status: "paid", payments: [] });
});

it("takes back an import, except for what was issued since", async () => {
  const importId = "from elsewhere";
  const { id, itemId } = await write();
  const other = await a.client.create("task", { title: "Imported" });
  await settle();
  await workspace.sql.query("update entity set import_id = $1 where id = any($2)", [
    importId,
    [id, itemId, other],
  ]);
  await a.client.update("invoice", id, { status: "issued" });
  await settle();
  expect(await workspace.app.get(SyncService).removeImport(anna.actor, importId)).toBe(1);
  await settle();
  expect(b.client.get(id)).toBeDefined();
  expect(b.client.get(itemId)).toBeDefined();
  expect(b.client.get(other)?.deleted ?? true).toBe(true);
});

it("draws a word of any length, and names a file with half an emoji cut off", async () => {
  const { id } = await write({ title: `${"x".repeat(79)}🎉` });
  await a.client.create("line_item", {
    invoiceId: id,
    title: "Long",
    description: "abcdefghij".repeat(9_000),
    quantity: 1,
    unitPrice: 1,
  });
  await settle();
  const began = Date.now();
  const response = await fetch(`${workspace.url}/api/invoices/${id}/pdf`, {
    headers: { authorization: `Bearer ${anna.token}` },
  });
  expect(response.status).toBe(200);
  expect(decodeURIComponent(response.headers.get("content-disposition") ?? "")).toContain("🎉");
  expect(Date.now() - began).toBeLessThan(10_000);
});

it("makes a PDF that is an electronic invoice as well, and keeps it", async () => {
  const { id } = await write({ reference: "PO <7>", servedUntil: "2026-05-31" });
  const read = async (path = "") => {
    const headers = { authorization: `Bearer ${anna.token}` };
    const response = await fetch(`${workspace.url}/api/invoices/${id}/pdf${path}`, { headers });
    expect(response.status).toBe(200);
    const place = decodeURIComponent(response.headers.get("content-disposition") ?? "");
    return { place, bytes: Buffer.from(await response.arrayBuffer()) };
  };
  const draft = await read();
  expect(draft.place).toContain("Rechnung Website.pdf");
  expect(draft.bytes.includes("factur-x.xml")).toBe(false);

  await a.client.update("invoice", id, { status: "issued" });
  await settle();
  const { number } = dataOf("invoice", id);
  const issued = await read("?download");
  expect(issued.place).toBe(`attachment; filename*=UTF-8''Rechnung ${number}.pdf`);
  const text = issued.bytes.toString("latin1");
  expect(text).toContain("<pdfaid:part>3</pdfaid:part>");
  expect(text).toContain("factur-x.xml");
  // Whatever changes later, they get what the customer has.
  await a.client.update("invoice", id, { status: "paid", sentOn: today });
  await settle();
  expect((await read()).bytes.equals(issued.bytes)).toBe(true);
  const { rows } = await workspace.sql.query(
    "select count(*)::int from invoice_pdf where content is not null",
  );
  expect(rows).toEqual([{ count: 1 }]);

  const invoice = dataOf("invoice", id);
  const xml = toXml({ invoice, content: invoice.issued as IssuedInvoice });
  expect(xml).toContain("<ram:IssuerAssignedID>PO &#60;7&#62;</ram:IssuerAssignedID>");
  expect(xml).toContain("<ram:DuePayableAmount>1200.00</ram:DuePayableAmount>");
  expect(xml).toContain("<ram:CityName>Graz</ram:CityName>");
  const other = await fetch(`${workspace.url}/api/invoices/${companyId}/pdf`, {
    headers: { authorization: `Bearer ${anna.token}` },
  });
  expect(other.status).toBe(404);
});

it("makes a PDF of a proposal, and shows its pages", async () => {
  const id = await a.client.create("proposal", { title: "Website", companyId, discount: 10 });
  await a.client.create("line_item", { proposalId: id, title: "Design", unitPrice: 100_000 });
  await a.client.create("line_item", {
    proposalId: id,
    title: "Hosting",
    unitPrice: 5_000,
    rhythm: "monthly",
    maxQuantity: 3,
  });
  await settle();
  const headers = { authorization: `Bearer ${anna.token}` };
  const pdf = await fetch(`${workspace.url}/api/proposals/${id}/pdf`, { headers });
  expect(pdf.status).toBe(200);
  const { number } = dataOf("proposal", id);
  const place = decodeURIComponent(pdf.headers.get("content-disposition") ?? "");
  expect(place).toBe(`inline; filename*=UTF-8''Angebot ${number} Website.pdf`);
  expect(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");

  const pages = await fetch(`${workspace.url}/api/proposals/${id}/pages`, { headers });
  const shown = (await pages.json()) as PdfPages;
  expect(shown.name).toContain("Website.pdf");
  expect(shown.pages).toHaveLength(1);
  expect(
    Buffer.from(shown.pages[0] ?? "", "base64")
      .subarray(8, 12)
      .toString(),
  ).toBe("WEBP");

  // Each has its own address, and only for whoever is signed in.
  const wrong = await fetch(`${workspace.url}/api/invoices/${id}/pdf`, { headers });
  expect(wrong.status).toBe(404);
  expect((await fetch(`${workspace.url}/api/proposals/${id}/pdf`)).status).toBe(401);
});

it("makes a PDF of a text that leaves no room for words", async () => {
  const words = [{ type: "text" as const, text: "Everything has to fit somehow", styles: {} }];
  const block = (type: string, more: Partial<PlainBlock> = {}): PlainBlock => ({
    id: type,
    type,
    props: {},
    content: words,
    children: [],
    ...more,
  });
  let deep = block("bulletListItem");
  for (let level = 0; level < 100; level++) deep = block("bulletListItem", { children: [deep] });
  const table = (columns: number) =>
    block("table", {
      content: { type: "tableContent", rows: [{ cells: Array(columns).fill(words) }] },
    } as Partial<PlainBlock>);
  const printed = {
    proposal: {
      ...entityDefinitions.proposal.defaults,
      title: "Deep",
    } as EntityDataByType["proposal"],
    items: [],
    text: [deep, table(8), table(300)],
    seller: { name: "Example Ltd", address: "", country: "AT" } as IssuedInvoice["seller"],
    buyer: { name: "Customer Ltd", address: "", country: "AT" } as IssuedInvoice["buyer"],
    currency: "EUR",
    language: "en" as const,
    day: today,
    isSmallBusiness: false,
  };
  const id = await a.client.create("proposal", { title: "Deep" });
  await settle();
  const { app } = workspace;
  const context = await app.get(ContextService).ofProposal(anna.actor, id, printed);
  const look = await app.get(BuiltInService).lookOf("proposal");
  const { content, problems } = await app
    .get(AssetsService)
    .drawWith(look, context, "Deep", { date: today });
  expect(content?.subarray(0, 5).toString()).toBe("%PDF-");
  expect(problems).toEqual([]);
  // What unite draws with is no template of anybody: a workspace starts without any.
  await a.client.requestSync();
  expect([...a.client.list("template"), ...a.client.list("design_system")]).toEqual([]);
});
