import { z } from "zod";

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
export const paymentDirections = ["in", "out"] as const;
export const paymentRhythms = ["once", "monthly", "quarterly", "yearly"] as const;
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
  notes: longText,
});

const contactFields = z.strictObject({
  name: line,
  companyId: id.nullable(),
  role: shortText.describe("What the person does at the company"),
  email: shortText,
  phone: shortText,
  notes: longText,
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
  notes: longText,
  closedAt,
});

const projectFields = z.strictObject({
  name: line,
  status: z.enum(projectStatuses),
  companyId: id.nullable(),
  ownerId: id.nullable().describe("Actor responsible for it"),
  startsOn: day.nullable(),
  dueOn: day.nullable(),
  notes: longText,
  closedAt,
});

const taskFields = z.strictObject({
  title: line,
  status: z.enum(taskStatuses).describe("GTD list the task is on"),
  projectId: id.nullable(),
  aboutId: id
    .nullable()
    .describe("Company, contact, opportunity, proposal, meeting or document the task is about"),
  assigneeId: id.nullable().describe("Actor responsible for the task"),
  dueOn: day.nullable(),
  notes: longText,
  closedAt,
});

const documentFields = z.strictObject({ title: line, projectId: id.nullable() });

const meetingFields = z.strictObject({
  title: line,
  startsAt: moment.nullable(),
  endsAt: moment.nullable(),
  location: shortText,
  companyId: id.nullable(),
  projectId: id.nullable(),
});

const attendeeFields = z.strictObject({
  meetingId: id,
  actorId: id.nullable().describe("Set for a member of the workspace"),
  contactId: id.nullable().describe("Set for somebody else"),
});

const proposalFields = z.strictObject({
  title: line,
  status: z.enum(proposalStatuses),
  opportunityId: id.nullable(),
  companyId: id.nullable(),
  contactId: id.nullable(),
  projectId: id.nullable().describe("Project that came out of it"),
  sentOn: day.nullable(),
  validUntil: day.nullable(),
  closedAt,
});

const lineItemFields = z.strictObject({
  proposalId: id,
  title: line,
  description: longText,
  /** Fractional, so that an item can move between two others without touching them. */
  position: z.number().finite(),
  quantity: z.number().finite().min(-1e9).max(1e9),
  unit: shortText.describe("Such as hours or pieces"),
  unitPrice: amount.describe("Net price of one unit, in cents"),
  taxRate: z.number().min(0).max(100).describe("In percent"),
});

const paymentFields = z.strictObject({
  title: line,
  direction: z.enum(paymentDirections),
  amount: z.int().min(0).max(1e13).describe("Gross, in cents, never negative: see direction"),
  dueOn: day,
  paidOn: day.nullable().describe("When it really happened. Ends the forecast for it."),
  rhythm: z.enum(paymentRhythms),
  repeatsUntil: day.nullable(),
  probability: percent,
  companyId: id.nullable(),
  projectId: id.nullable(),
  proposalId: id.nullable(),
  notes: longText,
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

const commentFields = z.strictObject({
  targetId: id.describe("Record the comment is about"),
  body: longText.regex(/\S/, "Must not be empty"),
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
  commentId: id.nullable(),
  byId: id.describe("Actor who caused it"),
  done: z.boolean().describe("Dealt with, no longer in the inbox"),
});

export interface EntityDataByType {
  company: z.infer<typeof companyFields>;
  contact: z.infer<typeof contactFields>;
  opportunity: z.infer<typeof opportunityFields>;
  project: z.infer<typeof projectFields>;
  task: z.infer<typeof taskFields>;
  document: z.infer<typeof documentFields>;
  meeting: z.infer<typeof meetingFields>;
  attendee: z.infer<typeof attendeeFields>;
  proposal: z.infer<typeof proposalFields>;
  line_item: z.infer<typeof lineItemFields>;
  payment: z.infer<typeof paymentFields>;
  balance: z.infer<typeof balanceFields>;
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
      kind: "lead",
      website: "",
      email: "",
      phone: "",
      address: "",
      vatId: "",
      notes: "",
    },
  },
  contact: {
    create: contactFields.partial().required({ name: true }),
    update: contactFields.partial(),
    defaults: { companyId: null, role: "", email: "", phone: "", notes: "" },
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
      notes: "",
    },
  },
  project: {
    create: projectFields.partial().required({ name: true }),
    update: projectFields.partial(),
    defaults: {
      closedAt: null,
      status: "active",
      companyId: null,
      ownerId: null,
      startsOn: null,
      dueOn: null,
      notes: "",
    },
  },
  task: {
    create: taskFields.partial().required({ title: true }),
    update: taskFields.partial(),
    defaults: {
      closedAt: null,
      status: "inbox",
      projectId: null,
      aboutId: null,
      assigneeId: null,
      dueOn: null,
      notes: "",
    },
  },
  document: {
    create: documentFields.partial().required({ title: true }),
    update: documentFields.partial(),
    defaults: { projectId: null },
  },
  meeting: {
    create: meetingFields.partial().required({ title: true }),
    update: meetingFields.partial(),
    defaults: { startsAt: null, endsAt: null, location: "", companyId: null, projectId: null },
  },
  attendee: {
    create: attendeeFields
      .partial({ actorId: true, contactId: true })
      .refine(({ actorId, contactId }) => Boolean(actorId) !== Boolean(contactId), {
        message: "Give either actorId or contactId",
      }),
    // Another person is another entry.
    update: z.strictObject({}),
    defaults: { actorId: null, contactId: null },
  },
  proposal: {
    create: proposalFields.partial().required({ title: true }),
    update: proposalFields.partial(),
    defaults: {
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
    defaults: { description: "", position: 0, quantity: 1, unit: "", unitPrice: 0, taxRate: 20 },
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
      paidOn: null,
      rhythm: "once",
      repeatsUntil: null,
      probability: 100,
      companyId: null,
      projectId: null,
      proposalId: null,
      notes: "",
    },
  },
  balance: { create: balanceFields, update: balanceFields.partial(), defaults: {} },
  file: {
    create: fileFields.partial({ description: true, targetId: true }),
    // Other content is another file. That way every version of the history can still be opened.
    update: fileFields.pick({ name: true, description: true, targetId: true }).partial(),
    defaults: { description: "", targetId: null },
  },
  comment: {
    create: commentFields.partial({ blockId: true, quote: true }),
    update: commentFields.pick({ body: true }).partial(),
    defaults: { blockId: null, quote: "" },
  },
  notification: {
    create: notificationFields.partial({ commentId: true, done: true }),
    update: notificationFields.pick({ done: true }).partial(),
    defaults: { commentId: null, done: false },
  },
} as const;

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
  data: EntityDataByType[T];
  /** What the server found out about a file. */
  content?: FileContent;
  /** Set on a comment that calls an agent. */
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
}

/** How an actor is called on screen, such as "Anna's Claude". */
export function displayName(actor: Actor, actors: readonly Actor[]): string {
  const owner = actor.ownerId && actors.find(({ id }) => id === actor.ownerId);
  if (owner) return `${owner.name}'s ${actor.name}`;
  return actor.kind === "agent" ? `${actor.name} (agent)` : actor.name;
}

/** Whether a comment calls the agent of whoever wrote it. */
export const callsAgent = (text: string) => /(?<![\w@.])@claude\b/i.test(text);

/**
 * Types with a body: rich text that several people write at once. It is a Yjs document and travels as
 * updates that can be merged in any order, unlike fields, where the last change wins.
 */
export const typesWithBody = ["document", "meeting", "proposal"] as const;
export type TypeWithBody = (typeof typesWithBody)[number];
export const hasBody = (type: EntityType): type is TypeWithBody =>
  (typesWithBody as readonly EntityType[]).includes(type);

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
