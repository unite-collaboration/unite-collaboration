import { z } from "zod";
import { type AssetConfig, cleanJson, MAX_CONFIG_LENGTH } from "./assets.js";
import { FIRST_POSITION, isPosition } from "./order.js";

/**
 * Takes out what no database can store: zero bytes, and halves of an emoji that was cut in two. They
 * mean nothing, and refusing the whole text because of them would help nobody.
 */
export const cleanText = (text: string) => text.replace(/\0|\p{Surrogate}/gu, "");
const text = (max: number) => z.string().overwrite(cleanText).max(max);

const id = z.uuid();
const line = text(500).regex(/\S/, "Must not be empty");
const shortText = text(500);
const longText = text(100_000);
/** Earlier than this, somebody is still typing the year, or something went wrong. */
const EARLIEST = "1000";
const isPlausible = (time: string) => time >= EARLIEST && time < ":";
const day = z.iso.date().refine(isPlausible, "This year cannot be right");
const compact = (value: string) => value.replace(/\s/g, "").toUpperCase();
/** The two digits after the country are a checksum of all the others. */
export function isIban(text: string) {
  const value = compact(text);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  const digits = (value.slice(4) + value.slice(0, 4)).replace(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}
const country = z
  .string()
  .regex(/^[A-Z]{2}$/, "Must be a code such as AT")
  .describe("Country as a code of two letters, such as AT");
/** Always written the same way, so that equal times are equal strings. */
const moment = z.iso
  .datetime({ offset: true })
  .overwrite((time) => new Date(time).toISOString())
  .refine(isPlausible, "This year cannot be right");
const amount = z.int().min(-1e13).max(1e13).describe("In cents");
const percent = z.int().min(0).max(100);
const rate = z.number().min(0).max(100).describe("In percent");
/** Where something is in a list that people put in order themselves, see `order.ts`. */
const position = z
  .string()
  .max(1_000)
  .refine(isPosition, "Not a position")
  .describe("Place in the list. Left out, it goes to the end. Do not make one up.");

/**
 * Who is mentioned in a text. `name` is what the text says after the @. The person stays the same when
 * they get another name, or when somebody else has the same one.
 */
const mentions = z
  .array(z.strictObject({ actorId: id, name: text(200).min(1) }))
  .max(100)
  .describe("Members mentioned with @ in the text. Left out, they are found by their names.");
export type Mention = z.infer<typeof mentions>[number];

export const taskStatuses = ["inbox", "next", "waiting", "someday", "done"] as const;
export type TaskStatus = (typeof taskStatuses)[number];
export const taskRhythms = [
  "every_day",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "yearly",
] as const;
export type TaskRhythm = (typeof taskRhythms)[number];
export const projectStatuses = ["planned", "active", "paused", "done"] as const;
export const companyKinds = ["lead", "customer", "partner", "supplier", "other"] as const;
export const opportunityStages = [
  "lead",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
] as const;
export const proposalStatuses = ["draft", "sent", "revised", "accepted", "declined"] as const;
/** How far people are with it, not whether it has taken place. */
export const meetingStatuses = ["created", "prepared", "debriefed"] as const;
/** Where money comes from and what it is spent on have a list of their own. */
export const categoryKinds = ["income", "expense"] as const;
export type CategoryKind = (typeof categoryKinds)[number];
/** In an order in which neighbours can be told apart in a chart, also by the colour-blind. Orange is for agents. */
export const categoryColors = [
  "blue",
  "teal",
  "yellow",
  "pink",
  "green",
  "violet",
  "red",
  "gray",
] as const;
export type CategoryColor = (typeof categoryColors)[number];
export const invoiceStatuses = ["draft", "issued", "paid", "cancelled"] as const;
/** An `advance` is paid before all is done, and deducted in the final invoice. */
export const invoiceKinds = ["invoice", "advance", "cancellation"] as const;
/**
 * Why there is tax on an invoice, or why not. `standard`: with the rate of each line item. `reverse_charge`: the
 * customer owes it, such as a company elsewhere in the EU, or for construction work. `intra_community`: goods to a
 * company elsewhere in the EU. `export`: goods to outside the EU. `outside`: a service that is taxed outside the EU.
 * `small_business`: exempt as a small business.
 */
export const taxCases = [
  "standard",
  "reverse_charge",
  "intra_community",
  "export",
  "outside",
  "small_business",
] as const;
export type TaxCase = (typeof taxCases)[number];
export const invoiceLanguages = ["de", "en"] as const;
export const paymentRhythms = ["monthly", "quarterly", "yearly"] as const;
/** What a meeting is, which decides what it is good for. */
export const meetingTypes = ["daily", "retro", "internal", "external"] as const;
export const projectAreas = ["product", "sales", "communication", "organisation"] as const;
export const goalStatuses = ["draft", "active", "reached", "dropped"] as const;
export const ideaStatuses = ["open", "accepted", "dropped"] as const;
/** What somebody has to say in an opportunity. */
export const contactRoles = ["champion", "decider", "blocker", "user"] as const;
export type ContactRole = (typeof contactRoles)[number];
/**
 * Why two records are connected. `mentioned` follows from the text by itself. `source` says that `fromId`
 * came out of `toId`, such as a task out of a meeting.
 */
export const referenceKinds = ["related", "source", "mentioned"] as const;
/** `failed` is about an automation that did not run, or did not get to its end. */
export const notificationReasons = ["mentioned", "assigned", "commented", "failed"] as const;
/** When an automation is for. It also decides where in unite it is offered. */
export const automationOccasions = [
  "click",
  "on_create",
  "on_status",
  "schedule",
  "before_meeting",
  "after_meeting",
] as const;
export type AutomationOccasion = (typeof automationOccasions)[number];
/** What an automation can be for, and what a run can be about. */
/** What an asset can be about. */
export const assetSubjects = [
  "company",
  "contact",
  "opportunity",
  "project",
  "task",
  "document",
  "meeting",
  "proposal",
  "invoice",
  "income",
  "expense",
  "goal",
  "idea",
  "feedback",
] as const;
export type AssetSubject = (typeof assetSubjects)[number];
/** What is `final` is kept exactly as it is. Whoever changes something makes another one. */
export const assetStatuses = ["draft", "final"] as const;
export type AssetStatus = (typeof assetStatuses)[number];

export const automationTypes = [
  "task",
  "project",
  "document",
  "meeting",
  "file",
  "company",
  "contact",
  "opportunity",
  "proposal",
  "invoice",
  "income",
  "expense",
  "goal",
  "idea",
  "feedback",
  "asset",
] as const satisfies EntityType[];
export type AutomationType = (typeof automationTypes)[number];

/** Files are named after what is in them, so the same file is stored only once. */
export const hashSchema = z.string().regex(/^[0-9a-f]{64}$/, "Must be a SHA-256 hash in hex");
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_QUOTE_LENGTH = 500;

/** How long something deleted can be restored. */
export const TRASH_DAYS = 30;

const companyFields = z.strictObject({
  name: line,
  kind: z.enum(companyKinds),
  website: shortText,
  email: shortText,
  phone: shortText,
  address: shortText.describe("Street, postal code and city, such as Ringstraße 1, 1010 Wien"),
  country,
  vatId: shortText.describe("VAT identification number"),
  industry: shortText.describe("What the company does, such as regional newspapers"),
  region: shortText.describe("Where it works, such as a country or a state"),
});

const contactFields = z.strictObject({
  name: line,
  companyId: id.nullable(),
  role: shortText.describe("What the person does at the company"),
  email: shortText,
  phone: shortText,
  address: shortText.describe("Of somebody who gets invoices without a company"),
  country,
  vatId: shortText.describe("VAT identification number of somebody who works alone"),
});

/** Set by the server and the devices whenever the status says so, see `closing.ts`. */
const closedAt = moment
  .nullable()
  .describe("When it was finished, won, lost or answered. Follows the status by itself.");

const categoryId = (kind: CategoryKind) =>
  id
    .nullable()
    .describe(
      `A category of the kind ${kind}, see find with type category. Left out, it is that of what this comes from.`,
    );

const opportunityFields = z.strictObject({
  name: line,
  stage: z.enum(opportunityStages),
  companyId: id.nullable(),
  contactId: id.nullable(),
  ownerId: id.nullable().describe("Actor responsible for it"),
  amount: amount.nullable().describe("What it is worth, without VAT, in cents"),
  probability: percent.nullable().describe("Chance of winning it, in percent"),
  closesOn: day.nullable().describe("When a decision is expected"),
  categoryId: categoryId("income"),
  summary: text(5_000).describe(
    "Where it stands, in two or three sentences, with what is in the way. Overwritten each time: the history keeps what it said before.",
  ),
  trigger: shortText.describe("Why right now"),
  lostReason: shortText.describe("Why it was lost. Needed for the stage lost."),
  closedAt,
});

/** Somebody who has a say in an opportunity. There can be several of each kind, and one can be several. */
const opportunityContactFields = z.strictObject({
  opportunityId: id,
  contactId: id,
  roles: z
    .array(z.enum(contactRoles))
    .max(contactRoles.length)
    .overwrite((roles) => contactRoles.filter((role) => roles.includes(role)))
    .describe(
      "Any number of them: champion speaks for us, decider signs, blocker is against it, user works with it",
    ),
  note: shortText,
});

const icon = text(32).describe("An emoji in front of the title, or nothing");

const goalFields = z.strictObject({
  title: line,
  status: z.enum(goalStatuses),
  measuredBy: shortText.describe("How everybody can tell that it is reached"),
  summary: text(5_000).describe("Where it stands today, in the same terms as measuredBy"),
  targetOn: day.nullable().describe("When it should be reached"),
  reviewOn: day.nullable().describe("When to look at it again"),
  ownerId: id.nullable().describe("Actor responsible for it"),
});

const projectFields = z.strictObject({
  name: line,
  status: z.enum(projectStatuses),
  companyId: id.nullable(),
  contactId: id.nullable(),
  ownerId: id.nullable().describe("The one actor responsible for it"),
  area: z.enum(projectAreas).nullable(),
  goalId: id.nullable().describe("Goal it contributes to"),
  opportunityId: id.nullable().describe("Opportunity it came out of, once that was won"),
  icon,
  startsOn: day.nullable(),
  dueOn: day.nullable(),
  closedAt,
});

const taskFields = z.strictObject({
  title: line,
  status: z.enum(taskStatuses).describe("GTD list the task is on"),
  parentId: id
    .nullable()
    .describe(
      "Task this one is a step of. Only one level: a task that has subtasks cannot be one itself.",
    ),
  projectId: id
    .nullable()
    .describe("Always empty for a subtask: it belongs to the project of its main task."),
  aboutId: id
    .nullable()
    .describe(
      "Any other record the task is about, such as an opportunity. For a project, there is projectId.",
    ),
  assigneeId: id
    .nullable()
    .describe("The one actor responsible for the task. Only in the inbox it may be nobody."),
  dueOn: day
    .nullable()
    .describe("For status waiting: when to ask again. It appears under Today on that day."),
  waitingFor: shortText.describe("Whom or what it waits for, with status waiting"),
  rhythm: z
    .enum(taskRhythms)
    .nullable()
    .describe(
      "How often it comes again. Once it is done, the next one is made by itself, with its text and subtasks, due on the next day after today. Never make it yourself. Always empty for a subtask.",
    ),
  previousId: id
    .nullable()
    .describe("The task before this one, if it comes again and again. Given by the server."),
  closedAt,
  position,
});

const documentFields = z.strictObject({
  title: line,
  parentId: id
    .nullable()
    .describe("Document this one is inside of, as deep as you like. Null for the top level."),
  position,
  icon,
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable(),
  aboutId: id
    .nullable()
    .describe("Any other record it belongs to, such as an opportunity or a meeting"),
});

const meetingFields = z.strictObject({
  title: line,
  status: z
    .enum(meetingStatuses)
    .describe("created, then prepared, and debriefed once notes and tasks are done afterwards"),
  type: z.enum(meetingTypes).nullable(),
  on: day
    .nullable()
    .describe("The day, if the time is not known. Empty as soon as there is a startsAt."),
  startsAt: moment.nullable(),
  location: shortText,
  companyId: id.nullable(),
  opportunityId: id.nullable(),
  projectId: id.nullable(),
});

const attendeeFields = z.strictObject({
  meetingId: id,
  actorId: id.nullable().describe("Set for a member of the workspace"),
  contactId: id.nullable().describe("Set for somebody else"),
  name: line.nullable().describe("Set for somebody who is not a contact and need not become one"),
});

/**
 * The recording of a meeting: a list of `Utterance`, which is in the Yjs document. It is a record of its own,
 * so that it can be deleted without the meeting, and does not have to be loaded with it.
 */
const transcriptFields = z.strictObject({ meetingId: id });

/** An idea, and which need it meets. What becomes of it are projects and tasks. */
const ideaFields = z.strictObject({
  title: line,
  status: z
    .enum(ideaStatuses)
    .describe("To be accepted, there has to be a project or a task it leads to"),
  need: text(2_000).describe("Which need it meets"),
  product: shortText.describe("Which product it is for"),
  goalId: id.nullable().describe("Goal it contributes to"),
});

/** What somebody said about the product. Connected with any number of ideas by references, or with none. */
const place = z.int().min(0).max(1e6);
const feedbackFields = z.strictObject({
  statement: text(1_000).regex(/\S/, "Must not be empty").describe("What was said"),
  companyId: id.nullable().describe("Who is behind it"),
  contactId: id.nullable().describe("Who said it"),
  meetingId: id.nullable().describe("Where it was said"),
  at: place.nullable().describe("Where in the transcript of that meeting, in seconds"),
  alsoAt: z
    .array(place)
    .max(100)
    .describe("Where else in the same transcript it came up again, in seconds"),
  source: shortText.describe("Where it is from, if not from a meeting"),
  saidOn: day.nullable(),
  important: z.boolean(),
});

const referenceFields = z.strictObject({
  kind: z
    .enum(referenceKinds)
    .describe(
      "related, or source if fromId came out of toId. mentioned follows from the text and cannot be set.",
    ),
  fromId: id.describe("Record that mentions the other one, for example a meeting"),
  toId: id.describe("Record it is about, for example a project that was talked about there"),
  at: place
    .nullable()
    .describe("If one of the two is a meeting: where in its transcript, in seconds"),
});

/** What a proposal starts with. */
export const FIRST_VERSION = "1.0";
const proposalFields = z.strictObject({
  title: line,
  number: z
    .int()
    .positive()
    .nullable()
    .describe("Given by the server, one after the other. Null until it knows about the proposal."),
  status: z
    .enum(proposalStatuses)
    .describe(
      "The server makes a sent proposal revised as soon as its text, its line items or what it says is changed. Set it to sent once the customer has the new version.",
    ),
  version: text(20).describe(
    "Free to choose, such as 2.0. With the first change after it was sent, the server counts up by itself, from 1.0 to 1.1, and leaves it at that until it is sent again.",
  ),
  opportunityId: id.nullable(),
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable().describe("Project that came out of it"),
  sentOn: day.nullable(),
  validUntil: day.nullable(),
  discount: rate.describe("Taken off all line items, in percent"),
  categoryId: categoryId("income"),
  layoutId: id
    .nullable()
    .describe(
      "The asset about it that is its PDF, made with a template that prints it. Null for the template of the settings. Any number of others can be about it as well.",
    ),
  closedAt,
});

const lineItemFields = z.strictObject({
  proposalId: id.nullable(),
  invoiceId: id.nullable(),
  title: line,
  description: longText,
  position,
  quantity: z
    .number()
    .finite()
    .min(-1e9)
    .max(1e9)
    .describe("How many. With a maxQuantity, how many are expected."),
  maxQuantity: z
    .number()
    .finite()
    .min(0)
    .max(1e9)
    .nullable()
    .describe("If it is charged by what is really used: the most that can be charged"),
  rhythm: z
    .enum(paymentRhythms)
    .nullable()
    .describe(
      "How often it is charged, such as monthly. The price is for one time then. Null for once. What is charged again and again has a total of its own.",
    ),
  unit: shortText.describe("Such as hours or pieces"),
  unitPrice: amount.describe("Net price of one unit, in cents"),
  taxRate: rate.describe("In percent. Left out, it is the one in the settings."),
});

const sum = z.int().min(0).max(1e13);

/**
 * Money that comes in or goes out, once or again and again. With a rhythm, its dates are calculated and not stored.
 * Only a date that turns out differently gets a record of its own, with `recurringId` and `recurringOn`.
 */
const movement = {
  amount: sum.describe("Including tax, in cents, never negative"),
  tax: sum.describe("How much of the amount is VAT, in cents. 0 if there is none."),
  dueOn: day.describe("When it is to be paid. With a rhythm, the first time."),
  paidOn: day
    .nullable()
    .describe("When it was really paid. Not for what has a rhythm: see settledUntil."),
  rhythm: z.enum(paymentRhythms).nullable().describe("How often it comes. Null for once."),
  endsOn: day.nullable().describe("With a rhythm: last day on which it can still be due"),
  settledUntil: day
    .nullable()
    .describe(
      "With a rhythm: up to this day, everything was paid as planned, or has a record of its own",
    ),
  recurringId: id
    .nullable()
    .describe(
      "The one with a rhythm of which this is a single date, with its own bill or amount. Or the forecast that this bill takes the place of",
    ),
  recurringOn: day
    .nullable()
    .describe("The date of the other one that this one replaces. Amount 0 skips it."),
  probability: percent,
};

/** What income or expenses are sorted by. People make, name and merge them as they like. */
const categoryFields = z.strictObject({
  title: line,
  kind: z
    .enum(categoryKinds)
    .describe("income also for invoices, proposals and opportunities. Never changes."),
  color: z.enum(categoryColors).describe("Left out, one that is not used yet"),
  isPassedOn: z
    .boolean()
    .describe(
      "What is in it only passes through, such as VAT for the tax office. It counts neither as income nor as an expense.",
    ),
  position,
});

/** Money that comes in without an invoice from here, such as a grant, or before there is one. */
const incomeFields = z.strictObject({
  title: line,
  categoryId: categoryId("income"),
  ...movement,
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable(),
  proposalId: id.nullable(),
});

/** Money that goes out. The bill is a file that is attached to it. */
const expenseFields = z.strictObject({
  title: line,
  categoryId: categoryId("expense"),
  ...movement,
  isForecast: z
    .boolean()
    .describe(
      "Only a guess of what it will cost, once or again and again, until there is a bill. The bill is an expense of its own, with this one as recurringId and its dueOn, or one of its dates, as recurringOn, and takes its place.",
    ),
  billedOn: day.nullable().describe("Date on the bill"),
  reference: shortText.describe("Number of the bill"),
  companyId: id.nullable().describe("Who gets the money"),
  contactId: id.nullable(),
  projectId: id.nullable().describe("What it was needed for"),
});

/** Money that has arrived for an invoice. Below zero if it was paid back. */
const receipt = z.strictObject({ on: day, amount });

const party = {
  name: z.string(),
  address: z.string(),
  country: z.string(),
  vatId: z.string(),
  email: z.string(),
};
const taxLine = z.strictObject({ rate: z.number(), net: z.number(), tax: z.number() });

/**
 * What an invoice says apart from its own fields, as it was on the day it was issued. The law wants it to stay that
 * way, whatever happens to the company, the settings and everything else.
 */
export const issuedSchema = z.strictObject({
  seller: z.strictObject({
    ...party,
    taxNumber: z.string(),
    registerNumber: z.string(),
    registerCourt: z.string(),
    iban: z.string(),
    bic: z.string(),
    phone: z.string(),
    website: z.string(),
  }),
  buyer: z.strictObject({
    ...party,
    person: z.string().describe("Whom it is for at the company"),
    isCompany: z.boolean(),
  }),
  currency: z.string(),
  items: z.array(
    z.strictObject({
      title: z.string(),
      description: z.string(),
      quantity: z.number(),
      unit: z.string(),
      unitPrice: z.number(),
      taxRate: z.number(),
      net: z.number(),
    }),
  ),
  /** What is taken off before tax. */
  discount: z.number(),
  net: z.number(),
  taxes: z.array(taxLine),
  tax: z.number(),
  gross: z.number(),
  /** Advance invoices that were deducted. */
  advances: z.array(
    z.strictObject({
      number: z.string(),
      issuedOn: z.string(),
      net: z.number(),
      taxes: z.array(taxLine),
      gross: z.number(),
    }),
  ),
  payable: z.number(),
  /** The invoice that this one cancels. */
  cancels: z.strictObject({ number: z.string(), issuedOn: z.string() }).nullable(),
  footer: z.string(),
});
export type IssuedInvoice = z.infer<typeof issuedSchema>;

/**
 * As a draft, everything can be changed. With the status `issued`, the server gives it a number and keeps what it
 * says, see `issued`. From then on it can only be paid or cancelled, and never be deleted.
 */
const invoiceFields = z.strictObject({
  title: line.describe("What it is for. It is the subject of the invoice."),
  number: shortText.nullable(),
  status: z
    .enum(invoiceStatuses)
    .describe(
      "issued gives it a number and cannot be undone. paid means that no more money is expected. cancelled makes an invoice that cancels it.",
    ),
  kind: z.enum(invoiceKinds).describe("An advance is deducted in a later one, see finalId"),
  companyId: id.nullable().describe("Who gets it. Its name, address and VAT number are on it."),
  contactId: id
    .nullable()
    .describe("Whom it is for at the company, or who gets it if there is no company"),
  projectId: id.nullable(),
  proposalId: id.nullable().describe("The proposal that is charged with it"),
  incomeId: id.nullable().describe("The planned income that it takes the place of"),
  incomeOn: day.nullable().describe("Which date of it, if that one has a rhythm"),
  categoryId: categoryId("income"),
  finalId: id.nullable().describe("Of an advance: the invoice in which it is deducted"),
  cancelsId: id.nullable(),
  servedFrom: day.nullable().describe("Day on which it was done or delivered, or the first one"),
  servedUntil: day.nullable().describe("Last day, if it took more than one"),
  taxCase: z.enum(taxCases),
  discount: rate.describe("Discount on all line items, in percent"),
  paymentDays: z.int().min(0).max(365).describe("Days to pay after it was issued"),
  reference: shortText.describe("Order number or reference of the customer"),
  language: z.enum(invoiceLanguages),
  text: text(5_000).describe("Printed above the line items"),
  layoutId: id
    .nullable()
    .describe(
      "The asset about it that is its PDF, made with a template that prints it. Null for the template of the settings. Any number of others can be about it as well.",
    ),
  issuedOn: day.nullable(),
  dueOn: day.nullable(),
  sentOn: day.nullable().describe("When it went to the customer"),
  payments: z
    .array(receipt)
    .max(200)
    .describe(
      "What has arrived in the bank for it, and when. Several if it was paid in parts. Give all of them, also those that are there already.",
    ),
  issued: issuedSchema.nullable(),
});
/** Decided by the server when an invoice is issued. */
const ofIssue = {
  number: true,
  cancelsId: true,
  issuedOn: true,
  dueOn: true,
  issued: true,
} as const;
const givenKind = z.enum(["invoice", "advance"]);

/**
 * What applies everywhere. There is exactly one, with the id `SETTINGS_ID`, and it cannot be deleted.
 */
/** A page of the app with its filters, or that of a record. Never an address of another site: people go there with one click. */
const VIEW_LINK = /^\/[a-z]+(\/[0-9a-f-]{36})?(\?[\w%&=.~*+-]*)?$/;
const viewFields = z.strictObject({
  title: line,
  link: shortText
    .regex(VIEW_LINK, "This is no page of the app")
    .describe("The page with its filters, such as /tasks?view=table&who=me"),
});

const settingsFields = z.strictObject({
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "Must be a code such as EUR")
    .describe("Currency of all amounts, as a code such as EUR"),
  taxRate: rate.describe("What new line items start with, in percent"),
  nextProposalNumber: z.int().min(1).max(1_000_000_000),
  companyName: shortText.describe("Name of the own company, as it is on invoices"),
  companyAddress: shortText.describe("Street, postal code and city, as they are on invoices"),
  companyCountry: country,
  vatId: shortText.describe("Own VAT identification number"),
  taxNumber: shortText.describe("Number at the tax office. Needed only without a VAT number."),
  registerNumber: shortText.describe("Number in the register of companies, such as FN 123456a"),
  registerCourt: shortText.describe("Court of that register"),
  iban: shortText.overwrite(compact).refine((value) => !value || isIban(value), "Not an IBAN"),
  bic: shortText.overwrite(compact),
  invoiceEmail: shortText.describe("Where customers can ask about an invoice"),
  phone: shortText,
  website: shortText,
  smallBusiness: z
    .boolean()
    .describe("Exempt from VAT as a small business. New invoices are without tax then."),
  paymentDays: z.int().min(0).max(365).describe("Days to pay that new invoices start with"),
  invoicePrefix: text(50).describe(
    "In front of the number of an invoice. {year} becomes the year, and then the numbers start anew each year.",
  ),
  nextInvoiceNumber: z.int().min(1).max(1_000_000_000),
  invoiceFooter: text(1_000).describe("Printed below every invoice, such as thanks"),
  logoId: id.nullable().describe("Picture with the own logo, for the head of what is printed"),
  color: z
    .string()
    .regex(/^(#[0-9a-f]{6})?$/, "Must be a colour such as #1f6feb")
    .describe("Own colour, for what is printed. May be empty."),
  invoiceTemplateId: id
    .nullable()
    .describe("Template that prints invoices. Null for the one unite comes with."),
  proposalTemplateId: id
    .nullable()
    .describe("Template that prints proposals. Null for the one unite comes with."),
});

const release = hashSchema.describe(
  "Name of an upload. It is given by the server when something is published",
);

/** Ready-made parts and rules, uploaded as code. A template belongs to one of them, and no two are alike. */
const designSystemFields = z.strictObject({
  title: line,
  description: text(2_000).describe("What it is for, in one or two sentences"),
  release,
});

/** One component that draws a kind of asset out of a config, uploaded as code. */
const templateFields = z.strictObject({
  title: line,
  description: text(2_000).describe("What it is for, in one or two sentences"),
  designSystemId: id.nullable().describe("Design system it is made with"),
  release,
  recordTypes: z
    .array(z.enum(assetSubjects))
    .describe(
      "What its assets can be about. Empty if they stand on their own. Follows from the release.",
    ),
  prints: z
    .enum(["invoice", "proposal"])
    .nullable()
    .describe("Set if it draws the invoice or the proposal itself. Follows from the release."),
});

/** What a template makes of a config. */
const assetFields = z.strictObject({
  title: line.describe("Name of the file, too"),
  status: z
    .enum(assetStatuses)
    .describe(
      "final: its PDF is kept exactly as it is, mostly because somebody passes it on. Any number about the same record can be final. draft again only if that was a mistake.",
    ),
  finalOn: day
    .nullable()
    .describe("Since when it is final. Today, unless somebody says otherwise."),
  templateId: id.nullable(),
  aboutId: id
    .nullable()
    .describe(
      "Record it is made from, such as a document or a proposal. Only of a type the template takes.",
    ),
  config: z
    .custom<AssetConfig>(
      (value) => typeof value === "object" && value !== null && !Array.isArray(value),
      "Must be an object",
    )
    .overwrite((value) => cleanJson(value, cleanText) as AssetConfig)
    .refine((value) => value !== undefined, "Must be JSON")
    .refine(
      (value) => value === undefined || JSON.stringify(value).length <= MAX_CONFIG_LENGTH,
      "This is too much for one asset",
    )
    .meta({ type: "object", additionalProperties: true })
    .describe(
      "What is on it. Which fields there are says the schema of the template, see get_template. A change names only the fields it is about, each as a whole. Null takes one out.",
    ),
  templateRelease: release,
  designRelease: release,
});

const fileFields = z.strictObject({
  name: line,
  description: longText,
  targetId: id.nullable().describe("Record the file belongs to"),
  hash: hashSchema,
  size: z.int().nonnegative().max(MAX_FILE_BYTES),
  mimeType: text(200),
});

/** Longer than the name of any status. */
export const MAX_STATUS = 50;
/** Whatever a record can reach. Which of them fit which type is in `states`. */
const everyStatus = [
  ...taskStatuses,
  ...projectStatuses,
  ...meetingStatuses,
  ...proposalStatuses,
  ...invoiceStatuses,
  ...opportunityStages,
  ...companyKinds,
  ...goalStatuses,
  ...ideaStatuses,
  ...assetStatuses,
] as const;
export type AnyStatus = (typeof everyStatus)[number];
/** What the Claude of a person does again and again. The instructions are its text. Only whoever made it can change it. */
const automationFields = z.strictObject({
  title: line,
  occasion: z
    .enum(automationOccasions)
    .describe(
      "When it is for. click: only when somebody starts it. on_create: when its person or their Claude makes a new record of recordType, or adds a file without saying where it belongs. on_status: when one of the two moves a record of recordType to the status in reaches. schedule: at a time. before_meeting: an hour before a meeting. after_meeting: once there is a transcript.",
    ),
  recordType: z
    .enum(automationTypes)
    .nullable()
    .describe(
      "What it is for. Every record of this type then has a button for it. Null if it is about none in particular, always so for schedule.",
    ),
  reaches: z
    .enum([...new Set(everyStatus)])
    .nullable()
    .describe(
      "Only for on_status: the status, the stage or the kind of the record that sets it off",
    ),
  monthDay: z
    .int()
    .min(1)
    .max(31)
    .nullable()
    .describe("Day of the month of a schedule, instead of weekdays. 31 is always the last one."),
  weekdays: z
    .array(z.int().min(1).max(7))
    .max(7)
    .overwrite((days) => [...new Set(days)].sort((a, b) => a - b))
    .describe("Days of a schedule. 1 is Monday, 7 is Sunday."),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Must be a time such as 08:30")
    .describe("Time of a schedule, in Vienna"),
  meetingType: z
    .enum(meetingTypes)
    .nullable()
    .describe("Only for meetings of this type. Without one, for all."),
  startsItself: z
    .boolean()
    .describe(
      "Whether it starts without a click, for everything but click. Only people can turn it on.",
    ),
});

/** One time an automation was started. What came of it is in `request`. */
const runFields = z.strictObject({
  automationId: id,
  aboutId: id.nullable().describe("The meeting, the file or another record it is about"),
  byItself: z.boolean().describe("Nobody has started it by hand"),
});

/**
 * Something only those who take part can see: itself, its messages and their files. That is decided when
 * something is created and never changes, see `audience` in the database.
 */
const conversationFields = z.strictObject({
  name: shortText.describe("May be empty. Then it is called by who takes part."),
});

/** Takes part in a conversation. Whoever starts one is added by the server. */
const participantFields = z.strictObject({
  conversationId: id,
  actorId: id,
  readAt: moment
    .nullable()
    .describe("`createdAt` of the last message this person has seen. Never moves back."),
});

const messageFields = z.strictObject({
  conversationId: id,
  body: longText.describe("May be empty if files are attached"),
  mentions,
  replyToId: id.nullable().describe("Message in the same conversation that this one answers"),
});

const commentFields = z.strictObject({
  targetId: id.describe("Record the comment is about"),
  parentId: id
    .nullable()
    .describe("First comment of the thread this one answers. There are no answers to answers."),
  body: longText.regex(/\S/, "Must not be empty"),
  mentions,
  resolvedAt: moment
    .nullable()
    .describe("When the thread was settled. Only the first comment of a thread has it."),
  blockId: text(100)
    .min(1)
    .nullable()
    .describe("Block of the text the comment is about, if it is about one"),
  quote: text(MAX_QUOTE_LENGTH).describe(
    "What that block said, to understand the comment when the text has changed",
  ),
});

/** Only the server creates these, and only `recipientId` gets to see them. */
const notificationFields = z.strictObject({
  recipientId: id,
  reason: z.enum(notificationReasons),
  aboutId: id.describe("Record to open"),
  commentId: id.nullable().describe("Comment or message that caused it"),
  byId: id.describe("Actor who caused it"),
  readAt: moment
    .nullable()
    .describe("`updatedAt` of the entry when this person last opened it. Never moves back."),
  done: z.boolean().describe("Dealt with, no longer in the inbox"),
});

export interface EntityDataByType {
  company: z.infer<typeof companyFields>;
  contact: z.infer<typeof contactFields>;
  opportunity: z.infer<typeof opportunityFields>;
  opportunity_contact: z.infer<typeof opportunityContactFields>;
  goal: z.infer<typeof goalFields>;
  project: z.infer<typeof projectFields>;
  task: z.infer<typeof taskFields>;
  document: z.infer<typeof documentFields>;
  meeting: z.infer<typeof meetingFields>;
  attendee: z.infer<typeof attendeeFields>;
  transcript: z.infer<typeof transcriptFields>;
  idea: z.infer<typeof ideaFields>;
  feedback: z.infer<typeof feedbackFields>;
  automation: z.infer<typeof automationFields>;
  run: z.infer<typeof runFields>;
  reference: z.infer<typeof referenceFields>;
  proposal: z.infer<typeof proposalFields>;
  line_item: z.infer<typeof lineItemFields>;
  income: z.infer<typeof incomeFields>;
  expense: z.infer<typeof expenseFields>;
  invoice: z.infer<typeof invoiceFields>;
  category: z.infer<typeof categoryFields>;
  settings: z.infer<typeof settingsFields>;
  design_system: z.infer<typeof designSystemFields>;
  template: z.infer<typeof templateFields>;
  asset: z.infer<typeof assetFields>;
  /** Belongs to the person who made it. Nobody else sees it. */
  view: z.infer<typeof viewFields>;
  conversation: z.infer<typeof conversationFields>;
  participant: z.infer<typeof participantFields>;
  message: z.infer<typeof messageFields>;
  file: z.infer<typeof fileFields>;
  comment: z.infer<typeof commentFields>;
  notification: z.infer<typeof notificationFields>;
}

const movementDefaults = {
  categoryId: null,
  tax: 0,
  paidOn: null,
  rhythm: null,
  endsOn: null,
  settledUntil: null,
  recurringId: null,
  recurringOn: null,
  probability: 100,
  companyId: null,
  contactId: null,
  projectId: null,
};

/** What a new workspace starts with. */
export const settingsDefaults = {
  currency: "EUR",
  taxRate: 20,
  nextProposalNumber: 1,
  companyName: "",
  companyAddress: "",
  companyCountry: "AT",
  vatId: "",
  taxNumber: "",
  registerNumber: "",
  registerCourt: "",
  iban: "",
  bic: "",
  invoiceEmail: "",
  phone: "",
  website: "",
  smallBusiness: false,
  paymentDays: 14,
  invoicePrefix: "{year}-",
  nextInvoiceNumber: 1,
  invoiceFooter: "",
  logoId: null as string | null,
  color: "",
  invoiceTemplateId: null as string | null,
  proposalTemplateId: null as string | null,
};

/**
 * The fixed set of entities. `create` lists what a new entity may contain, `update` what may change
 * later. Defaults live outside the schemas: Zod would otherwise fill them in on partial updates and
 * overwrite existing values. How entities depend on each other is in `relations.ts`.
 */
export const entityDefinitions = {
  company: {
    create: companyFields.partial().required({ name: true }),
    update: companyFields.partial(),
    defaults: {
      kind: "other",
      website: "",
      email: "",
      phone: "",
      address: "",
      country: "AT",
      vatId: "",
      industry: "",
      region: "",
    },
  },
  contact: {
    create: contactFields.partial().required({ name: true }),
    update: contactFields.partial(),
    defaults: {
      companyId: null,
      role: "",
      email: "",
      phone: "",
      address: "",
      country: "AT",
      vatId: "",
    },
  },
  opportunity: {
    create: opportunityFields.partial().required({ name: true }),
    update: opportunityFields.partial(),
    defaults: {
      closedAt: null,
      stage: "lead",
      companyId: null,
      contactId: null,
      ownerId: null,
      amount: null,
      probability: null,
      closesOn: null,
      categoryId: null,
      summary: "",
      trigger: "",
      lostReason: "",
    },
  },
  opportunity_contact: {
    create: opportunityContactFields.partial({ roles: true, note: true }),
    // Somebody else is another entry.
    update: opportunityContactFields.pick({ roles: true, note: true }).partial(),
    defaults: { roles: [] as ContactRole[], note: "" },
  },
  goal: {
    create: goalFields.partial().required({ title: true }),
    update: goalFields.partial(),
    defaults: {
      status: "active",
      measuredBy: "",
      summary: "",
      targetOn: null,
      reviewOn: null,
      ownerId: null,
    },
  },
  project: {
    create: projectFields.partial().required({ name: true }),
    update: projectFields.partial(),
    defaults: {
      closedAt: null,
      status: "active",
      companyId: null,
      contactId: null,
      ownerId: null,
      area: null,
      goalId: null,
      opportunityId: null,
      icon: "",
      startsOn: null,
      dueOn: null,
    },
  },
  task: {
    create: taskFields.omit({ previousId: true }).partial().required({ title: true }),
    update: taskFields.omit({ previousId: true }).partial(),
    defaults: {
      closedAt: null,
      status: "inbox",
      parentId: null,
      projectId: null,
      aboutId: null,
      assigneeId: null,
      dueOn: null,
      waitingFor: "",
      rhythm: null,
      previousId: null,
      position: FIRST_POSITION,
    },
  },
  document: {
    create: documentFields.partial().required({ title: true }),
    update: documentFields.partial(),
    defaults: {
      parentId: null,
      position: FIRST_POSITION,
      icon: "",
      companyId: null,
      contactId: null,
      projectId: null,
      aboutId: null,
    },
  },
  meeting: {
    create: meetingFields.partial().required({ title: true }),
    update: meetingFields.partial(),
    defaults: {
      status: "created",
      type: null,
      on: null,
      startsAt: null,
      location: "",
      companyId: null,
      opportunityId: null,
      projectId: null,
    },
  },
  attendee: {
    create: attendeeFields
      .partial({ actorId: true, contactId: true, name: true })
      .refine((who) => [who.actorId, who.contactId, who.name].filter(Boolean).length === 1, {
        message: "Give exactly one of actorId, contactId and name",
      }),
    // Another person is another entry.
    update: z.strictObject({}),
    defaults: { actorId: null, contactId: null, name: null },
  },
  transcript: {
    create: transcriptFields,
    update: z.strictObject({}),
    defaults: {},
  },
  idea: {
    create: ideaFields.partial().required({ title: true }),
    update: ideaFields.partial(),
    defaults: { status: "open", need: "", product: "", goalId: null },
  },
  feedback: {
    create: feedbackFields.partial().required({ statement: true }),
    update: feedbackFields.partial(),
    defaults: {
      companyId: null,
      contactId: null,
      meetingId: null,
      at: null,
      alsoAt: [],
      source: "",
      saidOn: null,
      important: false,
    },
  },
  automation: {
    create: automationFields.partial().required({ title: true }),
    update: automationFields.partial(),
    defaults: {
      occasion: "click",
      recordType: null,
      reaches: null,
      startsItself: false,
      weekdays: [1, 2, 3, 4, 5] as number[],
      monthDay: null,
      time: "08:00",
      meetingType: null,
    },
  },
  run: {
    create: runFields.partial({ aboutId: true, byItself: true }),
    // What came of it is in its request, and what a person says to that in a task.
    update: runFields.pick({}),
    defaults: { aboutId: null, byItself: false },
  },
  reference: {
    create: referenceFields
      .partial({ kind: true, at: true })
      .refine(({ fromId, toId }) => fromId !== toId, { message: "Nothing refers to itself" })
      .refine(({ kind }) => kind !== "mentioned", {
        message: "Mention it in the text, then this follows by itself",
      }),
    // Another record is another entry.
    update: referenceFields.pick({ at: true }).partial(),
    defaults: { kind: "related", at: null },
  },
  proposal: {
    create: proposalFields.omit({ number: true }).partial().required({ title: true }),
    update: proposalFields.omit({ number: true }).partial(),
    defaults: {
      number: null,
      version: FIRST_VERSION,
      discount: 0,
      closedAt: null,
      status: "draft",
      opportunityId: null,
      companyId: null,
      contactId: null,
      projectId: null,
      sentOn: null,
      validUntil: null,
      categoryId: null,
      layoutId: null,
    },
  },
  income: {
    create: incomeFields.partial().required({ title: true, amount: true, dueOn: true }),
    update: incomeFields.partial(),
    defaults: { ...movementDefaults, proposalId: null },
  },
  expense: {
    create: expenseFields.partial().required({ title: true, amount: true, dueOn: true }),
    update: expenseFields.partial(),
    defaults: { ...movementDefaults, isForecast: false, billedOn: null, reference: "" },
  },
  invoice: {
    // It has no line items yet, so it cannot be more than a draft.
    create: invoiceFields
      .omit({ ...ofIssue, status: true, payments: true })
      .extend({ kind: givenKind })
      .partial()
      .required({ title: true }),
    update: invoiceFields.omit(ofIssue).extend({ kind: givenKind }).partial(),
    defaults: {
      number: null,
      status: "draft",
      kind: "invoice",
      companyId: null,
      contactId: null,
      projectId: null,
      proposalId: null,
      incomeId: null,
      incomeOn: null,
      categoryId: null,
      finalId: null,
      cancelsId: null,
      servedFrom: null,
      servedUntil: null,
      taxCase: "standard",
      discount: 0,
      paymentDays: 14,
      reference: "",
      language: "de",
      text: "",
      layoutId: null,
      issuedOn: null,
      dueOn: null,
      sentOn: null,
      payments: [] as { on: string; amount: number }[],
      issued: null,
    },
  },
  line_item: {
    create: lineItemFields
      .partial()
      .required({ title: true })
      .refine(({ proposalId, invoiceId }) => Boolean(proposalId) !== Boolean(invoiceId), {
        message: "Give either proposalId or invoiceId",
      }),
    update: lineItemFields.omit({ proposalId: true, invoiceId: true }).partial(),
    defaults: {
      proposalId: null,
      invoiceId: null,
      description: "",
      position: FIRST_POSITION,
      quantity: 1,
      maxQuantity: null,
      rhythm: null,
      unit: "",
      unitPrice: 0,
      taxRate: 20,
    },
  },
  category: {
    create: categoryFields.partial({ color: true, isPassedOn: true, position: true }),
    // What is in it would be of the wrong kind.
    update: categoryFields.omit({ kind: true }).partial(),
    defaults: { color: "gray", isPassedOn: false, position: FIRST_POSITION },
  },
  design_system: {
    create: designSystemFields.partial({ description: true }),
    update: designSystemFields.partial(),
    defaults: { description: "" },
  },
  template: {
    create: templateFields
      .omit({ recordTypes: true, prints: true })
      .partial({ description: true, designSystemId: true }),
    update: templateFields.omit({ recordTypes: true, prints: true }).partial(),
    defaults: {
      description: "",
      designSystemId: null,
      recordTypes: [] as AssetSubject[],
      prints: null,
    },
  },
  asset: {
    // It starts with the latest releases.
    create: assetFields
      .omit({ status: true, finalOn: true, templateRelease: true, designRelease: true })
      .partial({ aboutId: true, config: true })
      .extend({ templateId: id }),
    // Another template is another asset.
    update: assetFields.omit({ templateId: true }).partial(),
    defaults: {
      status: "draft",
      finalOn: null,
      aboutId: null,
      config: {} as AssetConfig,
      templateRelease: "",
      designRelease: "",
    },
  },
  settings: {
    // Only the server creates it.
    create: settingsFields,
    update: settingsFields.partial(),
    defaults: settingsDefaults,
  },
  conversation: {
    create: conversationFields.partial(),
    update: conversationFields.partial(),
    defaults: { name: "" },
  },
  participant: {
    create: participantFields.partial({ readAt: true }),
    update: participantFields.pick({ readAt: true }).partial(),
    defaults: { readAt: null },
  },
  message: {
    create: messageFields.partial({ mentions: true, replyToId: true, body: true }),
    update: messageFields.pick({ body: true, mentions: true }).partial(),
    defaults: { body: "", mentions: [] as Mention[], replyToId: null },
  },
  file: {
    create: fileFields.partial({ description: true, targetId: true }),
    // Other content is another file. That way every version of the history can still be opened.
    update: fileFields.pick({ name: true, description: true, targetId: true }).partial(),
    defaults: { description: "", targetId: null },
  },
  comment: {
    create: commentFields.partial({
      parentId: true,
      mentions: true,
      resolvedAt: true,
      blockId: true,
      quote: true,
    }),
    update: commentFields.pick({ body: true, mentions: true, resolvedAt: true }).partial(),
    defaults: {
      parentId: null,
      mentions: [] as Mention[],
      resolvedAt: null,
      blockId: null,
      quote: "",
    },
  },
  view: { create: viewFields, update: viewFields.partial(), defaults: {} },
  notification: {
    create: notificationFields.partial({ commentId: true, readAt: true, done: true }),
    update: notificationFields.pick({ readAt: true, done: true }).partial(),
    defaults: { commentId: null, readAt: null, done: false },
  },
} as const;

/** The one entity of the type `settings`. */
export const SETTINGS_ID = "00000000-0000-4000-8000-000000000001";

export type EntityType = keyof EntityDataByType;
export const entityTypes = Object.keys(entityDefinitions) as [EntityType, ...EntityType[]];

export type EntityData = EntityDataByType[EntityType];
export type CreateData<T extends EntityType> = z.input<(typeof entityDefinitions)[T]["create"]>;
export type UpdateData<T extends EntityType> = z.input<(typeof entityDefinitions)[T]["update"]>;

export interface Entity<T extends EntityType = EntityType> {
  id: string;
  type: T;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  deleted: boolean;
  /** Went into the trash together with this entity, and comes back together with it. */
  deletedWith?: string;
  /** What it is called where it came from. No two records have the same. */
  externalId?: string;
  /** Where it can still be seen there. */
  sourceUrl?: string;
  /** The import that brought it here. */
  importId?: string;
  data: EntityDataByType[T];
  /** What the server found out about a file. */
  content?: FileContent;
  /** Set on a comment that calls an agent, on a task that was assigned to one, and on every run. */
  request?: AgentRequest;
}

export interface FileContent {
  /**
   * "missing": still on the device of whoever added it. "waiting": uploaded, not read yet.
   * "failed": could not be read. The file itself is fine.
   */
  state: "missing" | "waiting" | "done" | "failed";
  /** The beginning of the text in the file, up to `EXCERPT_LENGTH`. */
  text: string;
  /** Whether there is a small picture of it. */
  preview: boolean;
}

/** Enough to search in without a connection, without every device loading every book. */
export const EXCERPT_LENGTH = 20_000;

/** Where a file can be opened. Works for files that are still being uploaded, too: see the app. */
export const fileUrl = (id: string) => `/api/files/${id}/content`;
export const previewUrl = (id: string) => `/api/files/${id}/preview`;

export interface AgentRequest {
  agentId: string;
  /**
   * "waiting": the agent is being called. "called": it was, and has not started yet. "cancelled": its person has stopped a run.
   */
  state: "waiting" | "called" | "working" | "done" | "failed" | "cancelled";
  /** Why it failed, or why it takes longer. */
  problem: string | null;
  /** Where the agent's owner can watch it work. */
  sessionUrl: string | null;
  /** What it said to a run. Everything else is answered with a comment. */
  answer?: string;
  /** The task it has made for its person, because it cannot go on without them. */
  taskId?: string;
  /** Once that task is done, it goes on. */
  needsYou?: boolean;
}

export interface Actor {
  id: string;
  kind: "human" | "agent";
  name: string;
  /** The person an agent works for. It may do what they may do. */
  ownerId: string | null;
  /** Can no longer sign in. The name still appears in the history. */
  disabled: boolean;
  /** Somebody added them, and they have not signed in yet. */
  invited?: boolean;
  /** Changes with the picture, see `photoUrl`. Null for whoever has none. */
  photo: string | null;
}

/**
 * A small picture of somebody. The address changes with the picture, so browsers may keep it. Without a server, as on the
 * website, `photo` is an address itself.
 */
export const photoUrl = ({ id, photo }: Pick<Actor, "id" | "photo">) =>
  photo?.includes("/") ? photo : `/api/actors/${id}/photo?v=${photo}`;

const firstNameOf = ({ name }: Actor) => name.trim().split(/\s+/)[0] ?? name;

/** The first name of a person, as long as nobody else has the same one. */
function shortNameOf(actor: Actor, actors: readonly Actor[]) {
  const first = firstNameOf(actor);
  const isShared = actors.some(
    (other) => other.kind === "human" && other.id !== actor.id && firstNameOf(other) === first,
  );
  return isShared ? actor.name : first;
}

/**
 * How an actor is called on screen, next to their face: "Anna", or "Anna's Claude". The whole name is `name`, for where
 * somebody has to be told apart or is found by it.
 */
export function displayName(
  actor: Actor,
  actors: readonly Actor[],
  language: "en" | "de" = "en",
): string {
  const owner = actors.find(({ id }) => id === actor.ownerId);
  if (owner) {
    const name = shortNameOf(owner, actors);
    return language === "de" ? `${actor.name} von ${name}` : `${name}'s ${actor.name}`;
  }
  return actor.kind === "agent"
    ? `${actor.name} (${language === "de" ? "Agent" : "agent"})`
    : shortNameOf(actor, actors);
}

/**
 * Types with a body: rich text that several people write at once. It is a Yjs document and travels as
 * updates that can be merged in any order, unlike fields, where the last change wins.
 */
export const typesWithBody = [
  "document",
  "meeting",
  "proposal",
  "company",
  "contact",
  "opportunity",
  "project",
  "task",
  "income",
  "expense",
  "goal",
  "idea",
  "feedback",
  "automation",
] as const;
export type TypeWithBody = (typeof typesWithBody)[number];
export const hasBody = (type: EntityType): type is TypeWithBody =>
  (typesWithBody as readonly EntityType[]).includes(type);

/** Types with a Yjs document. In that of a transcript, there is a list instead of a text. */
export const typesWithDoc = [...typesWithBody, "transcript"] as const;
export const hasDoc = (type: EntityType): type is (typeof typesWithDoc)[number] =>
  (typesWithDoc as readonly EntityType[]).includes(type);

/** Name of the XML fragment inside the Yjs document. */
export const BODY_FRAGMENT = "body";
/**
 * What every body starts with: one empty paragraph, as a Yjs update in Base64. It has to be the same
 * bytes everywhere. If each editor created its own first paragraph, two people starting to write at
 * once would end up with two roots, and an editor shows only one.
 */
export const EMPTY_BODY =
  "AQcBAAcBBGJvZHkDCmJsb2NrR3JvdXAHAAEAAw5ibG9ja0NvbnRhaW5lcgcAAQEDCXBhcmFncmFwaCgAAQIPYmFja2dyb3VuZENvbG9yAXcHZGVmYXVsdCgAAQIJdGV4dENvbG9yAXcHZGVmYXVsdCgAAQINdGV4dEFsaWdubWVudAF3BGxlZnQoAAEBAmlkAXcFc3RhcnQA";

/** How the body is called wherever fields are listed. */
export const BODY_FIELD = "body";

/**
 * One entry in the history. Changes made in one go form a single entry, also when several people
 * work at the same time, so that it reads like a story and not like a log of key presses.
 */
export interface EntityVersion {
  version: number;
  operation: "create" | "update" | "delete" | "restore";
  /** Who took part, and which fields each of them changed. */
  changes: { actorId: string; fields: string[] }[];
  startedAt: string;
  endedAt: string;
  /** All fields as they were at the end. */
  data: EntityData;
}

export interface TextPart {
  text: string;
  kind: "same" | "added" | "removed";
  /** Who wrote it. Known for text added to a body. */
  actorId?: string;
}

export interface BlockChange {
  id: string;
  /** Kind of block, such as "paragraph" or "heading". */
  type: string;
  /** "formatted" and "moved" blocks have the same text as before. */
  kind: "added" | "removed" | "changed" | "formatted" | "moved";
  parts: TextPart[];
}

/** What a version changed compared to the one before. */
export interface VersionChanges {
  fields: { field: string; parts: TextPart[] }[];
  blocks: BlockChange[];
}
