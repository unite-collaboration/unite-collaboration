import {
  type Actor,
  addDays,
  canStartItself,
  describeTime,
  displayName,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  isIban,
  moneyFields,
  type Relation,
  relations,
  states,
} from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { language, locale, translate } from "./i18n";
import { titleOf } from "./links";
import { nameOfOption } from "./option-names";
import { nameOfMonthDay, namesOfWeekdays } from "./schedule";

export { nameOfOption };

/** Where customers of a European company usually are. */
const countries =
  "AT DE CH LI IT AU BE BG CA CY CZ DK EE ES FI FR GB GR HR HU IE IL IN IS JP LT LU LV MT NL NO NZ PL PT RO RS SE SG SI SK TR UA AE US ZA".split(
    " ",
  );

/** How a field is shown and edited. Derived from the contracts, so that it is always complete. */
export type FieldKind =
  | { kind: "text" | "long text" | "number" | "money" | "day" | "moment" | "actor" }
  /** Something that is so or not, and one or several places in a recording. */
  | { kind: "flag" | "time" | "times" }
  /** Days of a week or of a month, and the time of a clock. */
  | { kind: "weekdays" | "day of month" | "clock" }
  | { kind: "choice"; options: readonly string[] }
  /** Any number of them. In an input, they are separated by commas. */
  | { kind: "choices"; options: readonly string[] }
  | { kind: "link"; to: readonly EntityType[] };

export type Field = FieldKind & {
  name: string;
  label: string;
  required: boolean;
  /** What it means if nothing is chosen. */
  none?: string;
};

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
  finalOn: "Final",
  startsOn: "Starts",
  startsAt: "Starts",
  endsOn: "Ends",
  recurringId: "Date of",
  tax: "VAT in it",
  rhythm: "Comes again",
  billedOn: "Date of the bill",
  reference: "Reference",
  servedFrom: "Done on",
  servedUntil: "Done until",
  taxCase: "VAT",
  paymentDays: "Days to pay",
  finalId: "Deducted in",
  cancelsId: "Cancels",
  layoutId: "Layout",
  incomeId: "Planned as",
  companyAddress: "Address",
  companyCountry: "Country",
  registerNumber: "Company register number",
  registerCourt: "Register court",
  iban: "IBAN",
  bic: "BIC",
  invoiceEmail: "Email for questions",
  smallBusiness: "Small business without VAT",
  invoicePrefix: "In front of the number",
  nextInvoiceNumber: "Next number",
  invoiceFooter: "Below every invoice",
  recurringOn: "Instead of",
  isForecast: "Forecast",
  on: "Day",
  body: "Text",
  closedAt: "Closed",
  goalId: "Goal",
  maxQuantity: "At most",
  measuredBy: "Reached when",
  targetOn: "Reach by",
  reviewOn: "Look at again",
  at: "At",
  alsoAt: "Also at",
  saidOn: "Said on",
  need: "Which need it meets",
  product: "For which product",
  lostReason: "Lost because",
  trigger: "Why now",
  summary: "Where it stands",
  occasion: "Trigger",
  recordType: "Record type",
  reaches: "New status",
  startsItself: "Active",
  monthDay: "Repeat",
  weekdays: "Days of the week",
  time: "Time",
  meetingType: "Meeting type",
  recordTypes: "Made from",
  logoId: "Logo",
  color: "Colour",
  invoiceTemplateId: "Layout of invoices",
  proposalTemplateId: "Layout of proposals",
};

/** Where one type has a better name for it. */
const labelsOfType: Record<string, string> = {
  "task.parentId": "Main task",
  "project.goalId": "Contributes to",
  "idea.goalId": "Contributes to",
  "opportunity.amount": "Amount without VAT",
  "income.amount": "Amount with VAT",
  "expense.amount": "Amount with VAT",
  "expense.reference": "Number of the bill",
  "invoice.reference": "Reference of the customer",
  "invoice.text": "Text above the items",
  "settings.companyName": "Company",
  "settings.vatId": "Own VAT number",
  "line_item.rhythm": "Rhythm",
};

/** Where nothing says something as well. */
const noneOf: Record<string, string> = {
  "task.rhythm": "Once",
  "line_item.rhythm": "Once",
  "income.rhythm": "Once",
  "expense.rhythm": "Once",
  "settings.invoiceTemplateId": "Standard",
  "settings.proposalTemplateId": "Standard",
  "opportunity.categoryId": "Without category",
  "proposal.categoryId": "Without category",
  "invoice.categoryId": "Without category",
  "income.categoryId": "Without category",
  "expense.categoryId": "Without category",
  "automation.monthDay": "Weekly",
  "automation.recordType": "Independent of records",
  "automation.meetingType": "All types",
};

/** "settledUntil" becomes "Settled until", and "companyId" becomes "Company". */
export function labelOf(field: string) {
  const words = field.replace(/Id$/, "").replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  return translate(labels[field] ?? words.charAt(0).toUpperCase() + words.slice(1));
}

/** The parts of a Zod schema that say what is in it. */
interface Known {
  unwrap?: () => Known;
  def: { type: string; element?: Known };
  format?: string | null;
  maxLength?: number | null;
  options?: readonly string[];
}

function describeField(type: EntityType, name: string, optional: unknown): Field {
  let schema = optional as Known;
  let required = true;
  // A list can be unwrapped as well, but what is in it is not what the field is.
  while (schema.unwrap && schema.def.type !== "array") {
    if (schema.def.type === "nullable") required = false;
    schema = schema.unwrap();
  }
  const relation = (relations[type] as Record<string, Relation>)[name];
  const none = noneOf[`${type}.${name}`];
  const special = labelsOfType[`${type}.${name}`];
  const label = special ? translate(special) : labelOf(name);
  const own = { name, label, required, ...(none && { none: translate(none) }) };
  if (relation) return { ...own, kind: "link", to: relation.to };
  if (name.toLowerCase().endsWith("country")) return { ...own, kind: "choice", options: countries };
  if (schema.def.type === "enum") return { ...own, kind: "choice", options: schema.options ?? [] };
  if (name === "alsoAt") return { ...own, kind: "times" };
  // Which ones there are depends on what it is for, see `fittingField`.
  if (name === "reaches") return { ...own, kind: "choice", options: [], required: true };
  if (name === "weekdays") return { ...own, kind: "weekdays" };
  if (name === "monthDay") return { ...own, kind: "day of month" };
  if (type === "automation" && name === "time") return { ...own, kind: "clock" };
  if (schema.def.type === "array") {
    return { ...own, kind: "choices", options: schema.def.element?.options ?? [] };
  }
  if (schema.def.type === "boolean") return { ...own, kind: "flag" };
  if (name === "at") return { ...own, kind: "time" };
  if (schema.def.type === "number") {
    return { ...own, kind: moneyFields.includes(name) ? "money" : "number" };
  }
  if (schema.format === "uuid") return { ...own, kind: "actor" };
  if (schema.format === "date") return { ...own, kind: "day" };
  if (schema.format === "datetime") return { ...own, kind: "moment" };
  return {
    ...own,
    required: isTitle(own),
    kind: (schema.maxLength ?? 0) > 1_000 ? "long text" : "text",
  };
}

/** What a record is called: a whole sentence in the case of what somebody said. */
export const isTitle = ({ name }: Pick<Field, "name">) =>
  name === "title" || name === "name" || name === "statement";

/** Of a type, the one that is its title. */
export const titleFieldOf = (type: EntityType) => fieldsOf(type).find(isTitle);

/**
 * Whether a field says anything the way things are. Whom a task waits for only matters while it waits, and
 * a meeting that has a time needs no day.
 */
export function isUseful({ name }: Pick<Field, "name">, data: EntityData): boolean {
  const values = data as unknown as Record<string, unknown>;
  // Only after the first place.
  if (name === "alsoAt") return values.at != null || (values.alsoAt as number[]).length > 0;
  // What has to be paid is rarely uncertain.
  if (name === "probability" && "billedOn" in values) return values.probability !== 100;
  if ("startsItself" in data) return isAsked(name, data);
  if (values[name]) return true;
  switch (name) {
    // What comes again and again is settled date by date.
    case "paidOn":
      return !values.rhythm && !values.isForecast;
    // It has no bill yet, and a bill is none.
    case "billedOn":
    case "reference":
      return !values.isForecast;
    case "isForecast":
      return !values.recurringId && !values.paidOn && !values.billedOn;
    // One date of something that comes again and again, or a step of a task that does.
    case "rhythm":
      return !values.recurringId && !values.parentId;
    case "endsOn":
    case "settledUntil":
      return Boolean(values.rhythm);
    case "recurringId":
    case "recurringOn":
      return false;
    case "servedUntil":
      return Boolean(values.servedFrom);
    // A subtask is in the project of its main task.
    case "projectId":
      return !("assigneeId" in values && values.parentId);
    // Follows by itself.
    case "closedAt":
      return false;
    case "waitingFor":
      return values.status === "waiting";
    // Nobody can send what has no number yet.
    case "sentOn":
      return !("payments" in values) || values.status !== "draft";
    case "lostReason":
      return values.stage === "lost";
    case "on":
      return !values.startsAt;
    case "at":
      return Boolean(values.meetingId);
    default:
      return true;
  }
}

/** With the options that there are for this record. */
export const fittingField = (field: Field, data: EntityData): Field =>
  field.name === "reaches" && "recordType" in data && data.recordType
    ? ({ ...field, kind: "choice", options: states[data.recordType]?.options ?? [] } as Field)
    : field;

/** What an automation has to know depends on when it is for. */
function isAsked(name: string, data: EntityDataByType["automation"]) {
  const isScheduled = data.occasion === "schedule";
  if (name === "startsItself") return canStartItself(data.occasion);
  if (name === "recordType") return ["click", "on_create", "on_status"].includes(data.occasion);
  if (name === "reaches") return data.occasion === "on_status";
  if (name === "monthDay" || name === "time") return isScheduled;
  if (name === "weekdays") return isScheduled && data.monthDay === null;
  if (name === "meetingType") return data.recordType === "meeting";
  return true;
}

/** Whether a card has to say it. Whom a task waited for is history once it goes on. */
export function isWorthShowing({ name }: Pick<Field, "name">, data: EntityData): boolean {
  const values = data as unknown as Record<string, unknown>;
  if (name === "waitingFor" && values.status !== "waiting") return false;
  const value = values[name];
  return value != null && value !== "" && !(Array.isArray(value) && !value.length);
}

/** A name that depends on how things are: what a waiting task has is not a deadline. */
export function labelFor({ name, label }: Field, data: EntityData) {
  if (name !== "dueOn") return label;
  if ("waitingFor" in data && data.status === "waiting") return translate("Ask again");
  return "rhythm" in data && !("waitingFor" in data) && data.rhythm
    ? translate("First time")
    : label;
}

/** Whether a day needs its name next to it, where there is no column: only of a task or a project, everybody knows. */
export const needsLabel = (field: Field, data: EntityData) =>
  field.kind === "day" && (field.name !== "dueOn" || labelFor(field, data) !== field.label);

/** Follow from what people do elsewhere: they drag something, or write a name. */
const internal = ["position", "mentions", "icon"];
/** Changed only by what people do with an invoice, see `InvoiceStep`. */
const ofInvoice =
  "kind number status incomeId incomeOn finalId cancelsId issuedOn issued payments layoutId";
const internalOf: Partial<Record<EntityType, string[]>> = {
  invoice: ofInvoice.split(" "),
  // Chosen where its PDF is shown.
  proposal: ["layoutId"],
  // Follow from what somebody does on their pages.
  asset: ["status", "finalOn", "config", "templateRelease", "designRelease"],
  template: ["release", "designSystemId", "recordTypes", "prints"],
  design_system: ["release"],
};
const known = new Map<EntityType, Field[]>();

/** The fields of a type that can be edited, in the order of the contracts. */
export const fieldsOf = (type: EntityType): Field[] =>
  shownOf(type).filter(({ name }) => !internalOf[type]?.includes(name));

/** Everything people see of a type, also what only follows from what they do. */
function shownOf(type: EntityType): Field[] {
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
  shownOf(type).find((field) => field.name === name);

/** What is in the input for a value. */
export function toInput({ kind }: Field, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (kind === "money") return (Number(value) / 100).toFixed(2);
  if (kind === "flag") return value ? "true" : "";
  if (kind === "time") return describeTime(Number(value));
  if (kind === "times") return describeTimes(value);
  if (kind !== "moment") return String(value);
  const time = new Date(String(value));
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The value of an input, or undefined if it is not finished or makes no sense. */
export function fromInput(field: Field, text: string): unknown {
  const { kind, name, required } = field;
  if (kind === "times") {
    const times = text
      .split(/[,;]/)
      .filter((each) => each.trim())
      .map(readTime);
    return times.includes(undefined) ? undefined : times;
  }
  if (name === "iban" && text.trim()) return isIban(text) ? text : undefined;
  if (kind === "choices") return text.split(",").filter(Boolean);
  if (kind === "weekdays") return text.split(",").filter(Boolean).map(Number);
  if (kind === "day of month") return text ? Number(text) : null;
  if (kind === "clock") return /^\d\d:\d\d$/.test(text) ? text : undefined;
  if (kind === "text" || kind === "long text") return required && !text.trim() ? undefined : text;
  if (kind === "flag") return text === "true";
  if (!text) return required ? undefined : null;
  if (kind === "time") return readTime(text);
  if (kind === "number" || kind === "money") {
    const number = Number(text.replace(",", "."));
    if (!Number.isFinite(number)) return undefined;
    return kind === "money" ? Math.round(number * 100) : number;
  }
  // Somebody is still typing the year: "0002" on the way to "2027".
  if ((kind === "day" || kind === "moment") && text < "1900") return undefined;
  return kind === "moment" ? new Date(text).toISOString() : text;
}

const describeTimes = (value: unknown) => (value as number[]).map(describeTime).join(", ");

/** "16:45" is 1005 seconds. */
function readTime(text: string): number | undefined {
  if (!/^\d{1,3}(:[0-5]?\d){0,2}$/.test(text.trim())) return undefined;
  const parts = text.trim().split(":").map(Number);
  // A number alone are minutes, as people say it.
  return parts.length === 1
    ? (parts[0] ?? 0) * 60
    : parts.reduce((sum, part) => sum * 60 + part, 0);
}

/** In the currency of the workspace. */
export const formatMoney = (client: SyncClient, cents: number, digits = 2) =>
  (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: client.settings.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** What to call a month below a chart, and in full. */
export const nameOfMonth = (day: string, month: "short" | "long") =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, {
    month,
    ...(month === "long" && { year: "numeric" }),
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

/** A day as a date, for sentences in which "Today" would not fit. */
export const dateOfDay = (day: string) => dateOf(new Date(`${day}T00:00:00`));

/** Only the time, for where the day is known. */
export const timeOf = (moment: Date | string) =>
  new Date(moment).toLocaleTimeString(locale, { timeStyle: "short" });

const momentOf = (date: Date) => `${dateOf(date)}, ${timeOf(date)}`;

/** A day the way people say it: "Tomorrow", "Dec 28", "Jan 5, 2027". */
export function describeDay(day: string, today: string): string {
  if (day === today) return translate("Today");
  if (day === addDays(today, 1)) return translate("Tomorrow");
  if (day === addDays(today, -1)) return translate("Yesterday");
  return dateOfDay(day);
}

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
    case "time":
      return describeTime(Number(value));
    case "times":
      return describeTimes(value);
    case "flag":
      return value ? field.label : "";
    case "weekdays":
      return namesOfWeekdays(value as number[]);
    case "day of month":
      return nameOfMonthDay(Number(value));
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
    case "choices":
      return String(value).split(",").filter(Boolean).map(nameOfOption).join(", ");
    default:
      return String(value);
  }
}
