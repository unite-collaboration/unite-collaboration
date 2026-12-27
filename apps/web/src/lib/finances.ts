import {
  buyerOf,
  dueDayOf,
  isForecast,
  openAfterIssue,
  openOf,
  usualTaxCase,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { today } from "@/hooks/use-today";
import type { Tone } from "./choices";
import { shortDay } from "./fields";
import { t } from "./i18n";

export type Movement = LocalEntity<"income"> | LocalEntity<"expense">;
export type Invoice = LocalEntity<"invoice">;

export const isMovement = (entity: Pick<LocalEntity, "type">): entity is Movement =>
  entity.type === "income" || entity.type === "expense";
export const isInvoice = (entity: Pick<LocalEntity, "type">): entity is Invoice =>
  entity.type === "invoice";

/** A proposal or an invoice as the customer gets it, to save it. Without saying which one that was sent, it is the way it is now. */
export const pdfOf = ({ type, id }: Pick<LocalEntity, "type" | "id">, sent = "") =>
  `/api/${type}s/${id}/pdf?download${sent && `&sent=${sent}`}`;

/** The same as pictures, for `request`. */
export const pagesOf = ({ type, id }: Pick<LocalEntity, "type" | "id">, sent = "") =>
  `${type}s/${id}/pages${sent && `?sent=${sent}`}`;

/** Whether somebody can say with one click that the money has come or gone. */
export function canBePaid(entity: LocalEntity): boolean {
  if (isInvoice(entity)) return openOf(entity.data) > 0 && entity.data.kind !== "cancellation";
  return (
    isMovement(entity) && !entity.data.paidOn && !entity.data.rhythm && !isForecast(entity.data)
  );
}

export function markAsPaid(client: SyncClient, entity: LocalEntity) {
  if (isMovement(entity)) return client.update(entity.type, entity.id, { paidOn: today() });
  if (!isInvoice(entity)) return Promise.resolve();
  const { payments } = entity.data;
  return client.update("invoice", entity.id, {
    status: "paid",
    payments: [...payments, { on: today(), amount: openOf(entity.data) }],
  });
}

/** The day that matters for the money: when it came, or when it should. */
export function dayOfMoney(entity: Movement | Invoice): string {
  if (!isInvoice(entity)) return entity.data.paidOn ?? entity.data.dueOn;
  const { data } = entity;
  return data.status === "paid"
    ? (data.payments.at(-1)?.on ?? data.dueOn ?? today())
    : dueDayOf(data, today());
}

export interface Standing {
  text: string;
  tone: Tone;
  isLate?: boolean;
}

/** Where something stands, in the words of whoever waits for the money or has to send it. */
export function standingOf(entity: Movement | Invoice, on: string): Standing {
  const day = dayOfMoney(entity);
  const late: Standing = {
    text: t("Overdue since {day}", { day: shortDay(day) }),
    tone: "red",
    isLate: true,
  };
  const due: Standing = { text: t("Due {day}", { day: shortDay(day) }), tone: "gray" };
  if (isInvoice(entity)) {
    const { status, kind, payments, sentOn } = entity.data;
    if (kind === "cancellation") return { text: t("Cancellation"), tone: "gray" };
    if (status === "draft") return { text: t("Draft"), tone: "gray" };
    if (status === "cancelled") return { text: t("Cancelled"), tone: "red" };
    if (status === "paid") return { text: t("Paid {day}", { day: shortDay(day) }), tone: "green" };
    if (day < on) return late;
    if (!sentOn) return { text: t("Not sent yet"), tone: "amber" };
    return payments.length ? { text: t("Partly paid"), tone: "blue" } : due;
  }
  const { paidOn, probability } = entity.data;
  if (paidOn) {
    const text =
      entity.type === "income"
        ? t("Received {day}", { day: shortDay(paidOn) })
        : t("Paid {day}", { day: shortDay(paidOn) });
    return { text, tone: "green" };
  }
  if (isForecast(entity.data)) return standingOfForecast(day, on);
  if (day < on) return late;
  return probability < 100 ? { text: t("{n}% likely", { n: probability }), tone: "amber" } : due;
}

/** Where a forecast stands: it waits for its bill from its day on, and nobody is late before there is one. */
export const standingOfForecast = (day: string, on: string): Standing =>
  day <= on
    ? { text: t("Missing since {day}", { day: shortDay(day) }), tone: "amber" }
    : { text: t("Expected {day}", { day: shortDay(day) }), tone: "gray" };

/** What was sent stays, and can only be taken back with another invoice. */
export const canBeCancelled = (entity: LocalEntity): entity is Invoice =>
  isInvoice(entity) &&
  entity.data.kind !== "cancellation" &&
  Boolean(entity.data.number) &&
  ["issued", "paid"].includes(entity.data.status);

/** What a customer has already does not change any more. */
export const isLocked = (entity: LocalEntity, field: string) =>
  isInvoice(entity) && entity.data.status !== "draft" && !openAfterIssue.includes(field);

/** Where a customer is decides how an invoice is taxed. Whoever knows better can still choose otherwise. */
export function followingFrom(
  client: SyncClient,
  { id, type }: Pick<LocalEntity, "id" | "type">,
  data: Record<string, unknown>,
): Record<string, unknown> {
  if (type !== "invoice" || !("companyId" in data || "contactId" in data)) return data;
  const invoice = client.get(id);
  if (!invoice || !isInvoice(invoice) || isLocked(invoice, "taxCase")) return data;
  const { companyId, contactId } = { ...invoice.data, ...data };
  const company = client.get(companyId ?? "") as LocalEntity<"company"> | undefined;
  const contact = client.get(contactId ?? "") as LocalEntity<"contact"> | undefined;
  const taxCase = usualTaxCase(client.settings, buyerOf(company?.data, contact?.data));
  return { taxCase, ...data };
}
