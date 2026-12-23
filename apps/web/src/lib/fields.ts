import {
  type Actor,
  addDays,
  displayName,
  type EntityType,
  entityDefinitions,
  moneyFields,
  type Relation,
  relations,
} from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { language, locale, translate } from "./i18n";
import { titleOf } from "./links";

/** How a field is shown and edited. Derived from the contracts, so that it is always complete. */
export type FieldKind =
  | { kind: "text" | "long text" | "number" | "money" | "day" | "moment" | "actor" }
  | { kind: "choice"; options: readonly string[] }
  | { kind: "link"; to: readonly EntityType[] };

export type Field = FieldKind & { name: string; label: string; required: boolean };

const labels: Record<string, string> = {
  targetId: "Belongs to",
  fromId: "From",
  toId: "To",
  vatId: "VAT number",
  aboutId: "Belongs to",
  parentId: "Inside",
  assigneeId: "Assignee",
  dueOn: "Due",
  closesOn: "Closes",
  paidOn: "Paid",
  sentOn: "Sent",
  startsOn: "Starts",
  startsAt: "Starts",
  endsOn: "Ends",
  recurringId: "Date of",
  recurringOn: "Instead of",
  endsAt: "Ends",
  on: "Day",
  body: "Text",
  closedAt: "Closed",
};

/** "settledUntil" becomes "Settled until", and "companyId" becomes "Company". */
export function labelOf(field: string) {
  const words = field.replace(/Id$/, "").replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  return translate(labels[field] ?? words.charAt(0).toUpperCase() + words.slice(1));
}

/** The parts of a Zod schema that say what is in it. */
interface Known {
  unwrap?: () => Known;
  def: { type: string };
  format?: string | null;
  maxLength?: number | null;
  options?: readonly string[];
}

function describeField(type: EntityType, name: string, optional: unknown): Field {
  let schema = optional as Known;
  let required = true;
  while (schema.unwrap) {
    if (schema.def.type === "nullable") required = false;
    schema = schema.unwrap();
  }
  const relation = (relations[type] as Record<string, Relation>)[name];
  const own = { name, label: labelOf(name), required };
  if (relation) return { ...own, kind: "link", to: relation.to };
  if (schema.def.type === "enum") return { ...own, kind: "choice", options: schema.options ?? [] };
  if (schema.def.type === "number") {
    return { ...own, kind: moneyFields.includes(name) ? "money" : "number" };
  }
  if (schema.format === "uuid") return { ...own, kind: "actor" };
  if (schema.format === "date") return { ...own, kind: "day" };
  if (schema.format === "datetime") return { ...own, kind: "moment" };
  const isTitle = name === "title" || name === "name";
  return {
    ...own,
    required: isTitle,
    kind: (schema.maxLength ?? 0) > 1_000 ? "long text" : "text",
  };
}

/** Follow from what people do elsewhere: they drag something, or write a name. */
const internal = ["position", "mentions"];
const known = new Map<EntityType, Field[]>();

/** The fields of a type that can be edited, in the order of the contracts. */
export function fieldsOf(type: EntityType): Field[] {
  let fields = known.get(type);
  if (!fields) {
    const shape: Record<string, unknown> = entityDefinitions[type].update.shape;
    fields = Object.entries(shape)
      .filter(([name]) => !internal.includes(name))
      .map(([name, schema]) => describeField(type, name, schema));
    known.set(type, fields);
  }
  return fields;
}

export const fieldOf = (type: EntityType, name: string) =>
  fieldsOf(type).find((field) => field.name === name);

/** What is in the input for a value. */
export function toInput({ kind }: Field, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (kind === "money") return (Number(value) / 100).toFixed(2);
  if (kind !== "moment") return String(value);
  const time = new Date(String(value));
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The value of an input, or undefined if it is not finished or makes no sense. */
export function fromInput(field: Field, text: string): unknown {
  const { kind, required } = field;
  if (kind === "text" || kind === "long text") return required && !text.trim() ? undefined : text;
  if (!text) return required ? undefined : null;
  if (kind === "number" || kind === "money") {
    const number = Number(text.replace(",", "."));
    if (!Number.isFinite(number)) return undefined;
    return kind === "money" ? Math.round(number * 100) : number;
  }
  // Somebody is still typing the year: "0002" on the way to "2027".
  if ((kind === "day" || kind === "moment") && text < "1900") return undefined;
  return kind === "moment" ? new Date(text).toISOString() : text;
}

/** In the currency of the workspace. */
export const formatMoney = (client: SyncClient, cents: number, digits = 2) =>
  (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: client.settings.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** A day without its year, for what is near. */
export const shortDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });

/** The year only matters when it is another one. */
const dateOf = (date: Date) =>
  date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });

/** Only the time, for where the day is known. */
export const timeOf = (moment: Date | string) =>
  new Date(moment).toLocaleTimeString(locale, { timeStyle: "short" });

const momentOf = (date: Date) => `${dateOf(date)}, ${timeOf(date)}`;

/** A day the way people say it: "Tomorrow", "Dec 28", "Jan 5, 2027". */
export function describeDay(day: string, today: string): string {
  if (day === today) return translate("Today");
  if (day === addDays(today, 1)) return translate("Tomorrow");
  if (day === addDays(today, -1)) return translate("Yesterday");
  return dateOf(new Date(`${day}T00:00:00`));
}

/** "in" becomes "In". */
export const nameOfOption = (option: string) =>
  translate(option.charAt(0).toUpperCase() + option.slice(1));

/** Numbers that are a part of something. */
const percents = new Set(["probability", "discount", "taxRate"]);

/** A value the way people read it. */
export function describeValue(
  client: SyncClient,
  field: Field | undefined,
  value: unknown,
): string {
  if (value === null || value === undefined || value === "") return "";
  switch (field?.kind) {
    case "money":
      return formatMoney(client, Number(value));
    case "number":
      return percents.has(field.name) ? `${value}%` : Number(value).toLocaleString(locale);
    case "day":
      return dateOf(new Date(`${value}T00:00:00`));
    case "moment":
      return momentOf(new Date(String(value)));
    case "actor": {
      const actor: Actor | undefined = client.actors.find(({ id }) => id === value);
      return actor ? displayName(actor, client.actors, language) : "";
    }
    case "link":
      return titleOf(client.get(String(value)));
    case "choice":
      return nameOfOption(String(value));
    default:
      return String(value);
  }
}
