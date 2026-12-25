import { z } from "zod";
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
export const proposalStatuses = ["draft", "sent", "accepted", "declined"] as const;
/** How far people are with it, not whether it has taken place. */
export const meetingStatuses = ["created", "prepared", "debriefed"] as const;
export const paymentDirections = ["in", "out"] as const;
/** What money is for, or where it comes from. */
export const paymentCategories = [
  "personnel",
  "rent",
  "software",
  "contractors",
  "taxes",
  "travel",
  "funding",
  "other",
] as const;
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
export const notificationReasons = ["mentioned", "assigned", "commented"] as const;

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
  address: shortText,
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
});

/** Set by the server and the devices whenever the status says so, see `closing.ts`. */
const closedAt = moment
  .nullable()
  .describe("When it was finished, won, lost or answered. Follows the status by itself.");

const opportunityFields = z.strictObject({
  name: line,
  stage: z.enum(opportunityStages),
  companyId: id.nullable(),
  contactId: id.nullable(),
  ownerId: id.nullable().describe("Actor responsible for it"),
  amount: amount.nullable(),
  probability: percent.nullable().describe("Chance of winning it, in percent"),
  closesOn: day.nullable().describe("When a decision is expected"),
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
  endsAt: moment.nullable(),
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

const proposalFields = z.strictObject({
  title: line,
  number: z
    .int()
    .positive()
    .nullable()
    .describe("Given by the server, one after the other. Null until it knows about the proposal."),
  status: z.enum(proposalStatuses),
  opportunityId: id.nullable(),
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable().describe("Project that came out of it"),
  sentOn: day.nullable(),
  validUntil: day.nullable(),
  discount: rate.describe("Taken off all line items, in percent"),
  closedAt,
});

const lineItemFields = z.strictObject({
  proposalId: id,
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

const category = z
  .enum(paymentCategories)
  .nullable()
  .describe("What it is for. Funding is money such as grants.");

const paidAmount = z
  .int()
  .min(0)
  .max(1e13)
  .describe("Gross, in cents, never negative: see direction");

/**
 * Something that is paid again and again. Its dates are calculated and not stored. Only a date that
 * turns out differently gets a payment of its own, with `recurringId` and `recurringOn`.
 */
const recurringPaymentFields = z.strictObject({
  title: line,
  direction: z.enum(paymentDirections),
  category,
  amount: paidAmount,
  rhythm: z.enum(paymentRhythms),
  startsOn: day.describe("First time it is due"),
  endsOn: day.nullable().describe("Last day on which it can still be due"),
  settledUntil: day
    .nullable()
    .describe("Up to this day, everything was paid as planned, or has a payment of its own"),
  probability: percent,
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable(),
  proposalId: id.nullable(),
});

const paymentFields = z.strictObject({
  title: line,
  direction: z.enum(paymentDirections),
  category,
  amount: paidAmount,
  dueOn: day,
  paidOn: day.nullable().describe("When it really happened. Ends the forecast for it."),
  recurringId: id
    .nullable()
    .describe("Recurring payment of which this is one date, because it turned out differently"),
  recurringOn: day
    .nullable()
    .describe("The date of the recurring payment that this one replaces. Amount 0 skips it."),
  probability: percent,
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable(),
  proposalId: id.nullable(),
});

/**
 * What applies everywhere. There is exactly one, with the id `SETTINGS_ID`, and it cannot be deleted.
 */
const settingsFields = z.strictObject({
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "Must be a code such as EUR")
    .describe("Currency of all amounts, as a code such as EUR"),
  taxRate: rate.describe("What new line items start with, in percent"),
  nextProposalNumber: z.int().min(1).max(1_000_000_000),
});

/** What was really in the bank on a day. The forecast starts from the newest one. */
const balanceFields = z.strictObject({ on: day, amount });

const fileFields = z.strictObject({
  name: line,
  description: longText,
  targetId: id.nullable().describe("Record the file belongs to"),
  hash: hashSchema,
  size: z.int().nonnegative().max(MAX_FILE_BYTES),
  mimeType: text(200),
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
  reference: z.infer<typeof referenceFields>;
  proposal: z.infer<typeof proposalFields>;
  line_item: z.infer<typeof lineItemFields>;
  recurring_payment: z.infer<typeof recurringPaymentFields>;
  payment: z.infer<typeof paymentFields>;
  balance: z.infer<typeof balanceFields>;
  settings: z.infer<typeof settingsFields>;
  conversation: z.infer<typeof conversationFields>;
  participant: z.infer<typeof participantFields>;
  message: z.infer<typeof messageFields>;
  file: z.infer<typeof fileFields>;
  comment: z.infer<typeof commentFields>;
  notification: z.infer<typeof notificationFields>;
}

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
      vatId: "",
      industry: "",
      region: "",
    },
  },
  contact: {
    create: contactFields.partial().required({ name: true }),
    update: contactFields.partial(),
    defaults: { companyId: null, role: "", email: "", phone: "" },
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
    create: taskFields.partial().required({ title: true }),
    update: taskFields.partial(),
    defaults: {
      closedAt: null,
      status: "inbox",
      parentId: null,
      projectId: null,
      aboutId: null,
      assigneeId: null,
      dueOn: null,
      waitingFor: "",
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
      endsAt: null,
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
      discount: 0,
      closedAt: null,
      status: "draft",
      opportunityId: null,
      companyId: null,
      contactId: null,
      projectId: null,
      sentOn: null,
      validUntil: null,
    },
  },
  line_item: {
    create: lineItemFields.partial().required({ proposalId: true, title: true }),
    update: lineItemFields.omit({ proposalId: true }).partial(),
    defaults: {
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
  recurring_payment: {
    create: recurringPaymentFields.partial().required({
      title: true,
      direction: true,
      amount: true,
      rhythm: true,
      startsOn: true,
    }),
    update: recurringPaymentFields.partial(),
    defaults: {
      category: null,
      endsOn: null,
      settledUntil: null,
      probability: 100,
      companyId: null,
      contactId: null,
      projectId: null,
      proposalId: null,
    },
  },
  payment: {
    create: paymentFields.partial().required({
      title: true,
      direction: true,
      amount: true,
      dueOn: true,
    }),
    update: paymentFields.partial(),
    defaults: {
      category: null,
      paidOn: null,
      recurringId: null,
      recurringOn: null,
      probability: 100,
      companyId: null,
      contactId: null,
      projectId: null,
      proposalId: null,
    },
  },
  balance: { create: balanceFields, update: balanceFields.partial(), defaults: {} },
  settings: {
    // Only the server creates it.
    create: settingsFields,
    update: settingsFields.partial(),
    defaults: { currency: "EUR", taxRate: 20, nextProposalNumber: 1 },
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
  /** Set on a comment that calls an agent, and on a task that was assigned to one. */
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
  /** "waiting": the agent is being called. "called": it was, and has not started yet. */
  state: "waiting" | "called" | "working" | "done" | "failed";
  /** Why it failed, or why it takes longer. */
  problem: string | null;
  /** Where the agent's owner can watch it work. */
  sessionUrl: string | null;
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

/** A small picture of somebody. The address changes with the picture, so browsers may keep it. */
export const photoUrl = ({ id, photo }: Pick<Actor, "id" | "photo">) =>
  `/api/actors/${id}/photo?v=${photo}`;

/** How an actor is called on screen, such as "Anna's Claude". */
export function displayName(
  actor: Actor,
  actors: readonly Actor[],
  language: "en" | "de" = "en",
): string {
  const owner = actor.ownerId && actors.find(({ id }) => id === actor.ownerId);
  if (owner) {
    return language === "de" ? `${actor.name} von ${owner.name}` : `${owner.name}'s ${actor.name}`;
  }
  return actor.kind === "agent"
    ? `${actor.name} (${language === "de" ? "Agent" : "agent"})`
    : actor.name;
}

/** Whether a comment calls the agent of whoever wrote it. */
export const callsAgent = (text: string) => /(?<![\w@.])@claude\b/i.test(text);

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
  "recurring_payment",
  "payment",
  "goal",
  "idea",
  "feedback",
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
