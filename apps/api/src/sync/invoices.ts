import { randomUUID } from "node:crypto";
import {
  type Actor,
  type Advance,
  addDays,
  advanceOf,
  buyerOf,
  cancellationOf,
  contentOfInvoice,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  gapsOf,
  invoiceNumber,
  openAfterIssue,
  receivedOf,
  SETTINGS_ID,
  usualTaxCase,
} from "@unite/contracts";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import {
  company,
  contact,
  entity,
  income,
  invoice,
  invoicePdf,
  lineItem,
  settings,
} from "../database/schema.js";
import { lookOf } from "./assets.js";
import { nextSeq } from "./feed.js";
import { insertEntity } from "./insert.js";
import { Rejection } from "./rejection.js";

/*
 * What the law wants of invoices: numbers without gaps, given only here, and nothing that changes or disappears once an
 * invoice is issued. Call these functions only under the write lock: it is what keeps the numbers in order.
 */

type Invoice = EntityDataByType["invoice"];

/** Whether an invoice has to stay as it is. */
export const isIssued = (type: EntityType, data: EntityData): data is Invoice =>
  type === "invoice" && (data as Invoice).status !== "draft";

/** For seven years after the one it is from (§ 132 BAO, § 11 UStG). */
const YEARS_TO_KEEP = 7;
/** Which day it is where most of the people are: an invoice of one minute past midnight is from the new day. */
export const dayOf = (now: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Vienna" }).format(now);
const yearOf = (day: string) => Number(day.slice(0, 4));

export function checkInvoiceCanGo(type: EntityType, data: EntityData, now = new Date()) {
  if (!isIssued(type, data) || !data.issuedOn) return;
  if (yearOf(dayOf(now)) - yearOf(data.issuedOn) > YEARS_TO_KEEP) return;
  throw new Rejection(
    `An issued invoice has to be kept for ${YEARS_TO_KEEP} years. Set its status to cancelled instead`,
  );
}

/** What is on an issued invoice cannot be changed, and nothing can be added or taken away. */
export async function checkLineItem(tx: Transaction, type: EntityType, data: EntityData) {
  if (type !== "line_item" || !("invoiceId" in data) || !data.invoiceId) return;
  const [found] = await tx.select().from(invoice).where(eq(invoice.id, data.invoiceId));
  if (found && isIssued("invoice", found))
    throw new Rejection("The invoice is issued already, so its line items cannot change");
}

/** What a new invoice starts with, as far as nobody has said otherwise. */
export async function completeInvoice(tx: Transaction, given: object, data: Invoice) {
  const own = await readSettings(tx);
  await checkFinal(tx, data);
  return {
    ...data,
    incomeOn: await dateOfIncome(tx, data),
    paymentDays: "paymentDays" in given ? data.paymentDays : own.paymentDays,
    taxCase: "taxCase" in given ? data.taxCase : usualTaxCase(own, await buyerIn(tx, data)),
  };
}

/**
 * Checks a change to an invoice, and does what it means: with the status `issued` it gets its number and keeps what it
 * says, and with `cancelled` there is another one that takes it back.
 */
export async function settleInvoice(
  tx: Transaction,
  author: Actor,
  id: string,
  data: Invoice,
  before: Invoice,
  /** What the change names itself. */
  given: object,
): Promise<Invoice> {
  if (data.incomeId !== before.incomeId || data.incomeOn !== before.incomeOn)
    data = { ...data, incomeOn: await dateOfIncome(tx, data) };
  if (before.status === "draft") {
    if (data.finalId !== before.finalId || data.kind !== before.kind)
      await checkFinal(tx, data, id);
    if (data.status === "cancelled")
      throw new Rejection("A draft was never sent. Delete it instead of cancelling it");
    if (data.status !== "draft") {
      const issued = await issue(tx, id, data);
      return settlePayments(issued, { ...issued, status: "issued", payments: [] });
    }
    if (data.payments.length || data.sentOn)
      throw new Rejection("Set the status to issued first, so that it gets a number");
    // Another customer can mean other tax.
    const isSame = data.companyId === before.companyId && data.contactId === before.contactId;
    if (isSame || "taxCase" in given) return data;
    return { ...data, taxCase: usualTaxCase(await readSettings(tx), await buyerIn(tx, data)) };
  }

  const old = before as unknown as Record<string, unknown>;
  const locked = Object.entries(data).find(
    ([field, value]) =>
      !openAfterIssue.includes(field) && JSON.stringify(value) !== JSON.stringify(old[field]),
  );
  if (locked)
    throw new Rejection(
      `${locked[0]} cannot change any more, because the invoice is issued. Cancel it and write a new one`,
    );
  if (data.finalId !== before.finalId) {
    await checkStillOpen(tx, before.finalId);
    await checkFinal(tx, data, id);
  }
  const settled = settlePayments(data, before);
  if (data.status === before.status) return settled;
  if (before.kind === "cancellation") throw new Rejection("It only takes back another invoice");
  if (before.status === "cancelled") throw new Rejection("What is cancelled stays cancelled");
  if (data.status === "draft")
    throw new Rejection("An issued invoice cannot become a draft again. Cancel it instead");
  if (data.status === "cancelled") {
    await checkStillOpen(tx, before.finalId);
    await cancel(tx, author, id, data);
    // A proposal or a plan that it was for can be charged again.
    await freeAdvances(tx, id);
  }
  return settled;
}

/** All of it has arrived, so it is paid. And if somebody only says that it is, it has arrived today. */
function settlePayments(data: Invoice, before: Invoice): Invoice {
  if (before.kind === "cancellation" || !data.issued) return data;
  const open = data.issued.payable - receivedOf(data.payments);
  if (data.status === "paid" && before.status === "issued" && !data.payments.length && open > 0)
    return { ...data, payments: [{ on: dayOf(new Date()), amount: open }] };
  const isNew = JSON.stringify(data.payments) !== JSON.stringify(before.payments);
  // The advances have covered it.
  if (data.status === "issued" && before.status === "issued" && open <= 0 && !data.issued.payable)
    return { ...data, status: "paid" };
  if (data.status === "issued" && isNew && data.payments.length && open <= 0)
    return { ...data, status: "paid" };
  return data;
}

async function issue(tx: Transaction, id: string, data: Invoice): Promise<Invoice> {
  const today = dayOf(new Date());
  const own = await readSettings(tx);
  const items = await tx
    .select({ item: lineItem })
    .from(lineItem)
    .innerJoin(entity, eq(entity.id, lineItem.id))
    .where(and(eq(lineItem.invoiceId, id), isNull(entity.deletedAt)))
    .orderBy(asc(lineItem.position));
  const parts = {
    invoice: data,
    items: items.map(({ item }) => item),
    settings: own,
    buyer: await buyerIn(tx, data),
    advances: await advancesOf(tx, id),
  };
  const gaps = gapsOf(parts);
  if (gaps.length) {
    const list = gaps.map(({ message }) => message).join(". ");
    throw new Rejection(`The invoice is not complete: ${list}`);
  }
  // However templates change from now on, this one looks the way it was issued.
  await tx.insert(invoicePdf).values({ invoiceId: id, look: await lookOf(tx, "invoice", id) });
  return {
    ...data,
    number: await nextNumber(tx, own, today),
    issuedOn: today,
    dueOn: addDays(today, data.paymentDays),
    issued: contentOfInvoice(parts),
  };
}

/** The advances that are deducted. All of them have to be out: a draft could still change. */
async function advancesOf(tx: Transaction, id: string): Promise<Advance[]> {
  const rows = await tx
    .select({ invoice })
    .from(invoice)
    .innerJoin(entity, eq(entity.id, invoice.id))
    .where(and(eq(invoice.finalId, id), isNull(entity.deletedAt), ne(invoice.status, "cancelled")))
    .orderBy(asc(invoice.issuedOn), asc(invoice.number));
  return rows.map(({ invoice }) => {
    const advance = advanceOf(invoice);
    if (!advance) throw new Rejection(`The advance ${invoice.title} has not been issued yet`);
    return advance;
  });
}

/** An advance is deducted in an ordinary invoice that nobody has seen yet. */
async function checkFinal(tx: Transaction, { kind, finalId }: Invoice, id?: string) {
  if (kind === "advance" && id) {
    const [inside] = await tx.select().from(invoice).where(eq(invoice.finalId, id)).limit(1);
    if (inside) throw new Rejection("Advances are deducted in it, so it cannot be one itself");
  }
  if (!finalId) return;
  if (kind !== "advance") throw new Rejection("Only an advance is deducted in another invoice");
  const [final] = await tx.select().from(invoice).where(eq(invoice.id, finalId));
  if (!final || final.id === id || final.kind !== "invoice")
    throw new Rejection("finalId has to be an ordinary invoice");
  if (final.status !== "draft")
    throw new Rejection("The final invoice is issued already, so nothing can be deducted any more");
}

/** Without its date, an invoice for what comes again and again would be counted on top of it. */
async function dateOfIncome(tx: Transaction, { incomeId, incomeOn }: Invoice) {
  if (!incomeId) return incomeOn;
  const [found] = await tx.select().from(income).where(eq(income.id, incomeId));
  if (!found?.rhythm) return null;
  if (!incomeOn)
    throw new Rejection("The income comes again and again: say with incomeOn which date it is for");
  return incomeOn;
}

/** Once the final invoice is out, it says that this advance was deducted. */
async function checkStillOpen(tx: Transaction, finalId: string | null) {
  if (!finalId) return;
  const [final] = await tx.select().from(invoice).where(eq(invoice.id, finalId));
  if (final && final.status !== "draft" && final.status !== "cancelled")
    throw new Rejection(`It is deducted in the invoice ${final.number}. Cancel that one first`);
}

/** What was deducted in a cancelled invoice can be deducted in the next one. */
async function freeAdvances(tx: Transaction, id: string) {
  const freed = await tx
    .update(invoice)
    .set({ finalId: null })
    .where(eq(invoice.finalId, id))
    .returning({ id: invoice.id });
  if (!freed.length) return;
  const ids = freed.map((each) => each.id);
  await tx.update(entity).set({ seq: nextSeq }).where(inArray(entity.id, ids));
}

async function cancel(tx: Transaction, author: Actor, id: string, data: Invoice) {
  const { number, issuedOn, issued } = data;
  if (!number || !issuedOn || !issued) throw new Error(`Invoice ${id} was issued without a number`);
  const today = dayOf(new Date());
  const cancellationId = randomUUID();
  await insertEntity(tx, author.id, "invoice", cancellationId, {
    ...data,
    kind: "cancellation",
    status: "issued",
    number: await nextNumber(tx, await readSettings(tx), today),
    issuedOn: today,
    dueOn: today,
    sentOn: null,
    payments: [],
    incomeId: null,
    incomeOn: null,
    finalId: null,
    cancelsId: id,
    text: "",
    layoutId: null,
    issued: cancellationOf(issued, number, issuedOn),
  } satisfies Invoice);
  const [printed] = await tx.select().from(invoicePdf).where(eq(invoicePdf.invoiceId, id));
  // The same paper, but not what somebody wrote for the other one.
  const look = printed?.look && { ...printed.look, config: null };
  await tx.insert(invoicePdf).values({ invoiceId: cancellationId, look });
}

type Settings = typeof settings.$inferSelect;

/** The next number that is free. Where it contains the year, each year starts with 1 again. */
async function nextNumber(tx: Transaction, own: Settings, today: string): Promise<string> {
  const { invoicePrefix: prefix } = own;
  let next = own.nextInvoiceNumber;
  const [latest] = await tx
    .select({ number: invoice.number, issuedOn: invoice.issuedOn })
    .from(invoice)
    .where(isNotNull(invoice.number))
    .orderBy(desc(invoice.issuedOn), desc(invoice.number))
    .limit(1);
  // Unless somebody has set it by hand since, the counter still belongs to last year.
  const isFromBefore =
    latest?.issuedOn &&
    yearOf(latest.issuedOn) < yearOf(today) &&
    latest.number === invoiceNumber(prefix, latest.issuedOn, next - 1);
  if (prefix.includes("{year}") && isFromBefore) next = 1;
  for (; ; next += 1) {
    const number = invoiceNumber(prefix, today, next);
    const [taken] = await tx.select().from(invoice).where(eq(invoice.number, number)).limit(1);
    if (taken) continue;
    // Counting is not an edit, so the history does not list it.
    await tx.update(settings).set({ nextInvoiceNumber: next + 1 });
    await tx.update(entity).set({ seq: nextSeq }).where(eq(entity.id, SETTINGS_ID));
    return number;
  }
}

async function buyerIn(tx: Transaction, { companyId, contactId }: Invoice) {
  const [firm] = companyId ? await tx.select().from(company).where(eq(company.id, companyId)) : [];
  const [person] = contactId
    ? await tx.select().from(contact).where(eq(contact.id, contactId))
    : [];
  return buyerOf(firm, person);
}

async function readSettings(tx: Transaction) {
  const [found] = await tx.select().from(settings);
  if (!found) throw new Error("The settings are missing");
  return found;
}
