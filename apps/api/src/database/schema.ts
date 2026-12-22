import {
  closedStates,
  companyKinds,
  type EntityData,
  type EntityVersion,
  entityTypes,
  notificationReasons,
  opportunityStages,
  paymentDirections,
  paymentRhythms,
  projectStatuses,
  proposalStatuses,
  taskStatuses,
} from "@unite/contracts";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  halfvec,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const moment = (column: string) => timestamp(column, { withTimezone: true });

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const actorKind = pgEnum("actor_kind", ["human", "agent"]);
export const entityType = pgEnum("entity_type", entityTypes);
export const taskStatus = pgEnum("task_status", taskStatuses);
export const operation = pgEnum("operation", ["create", "update", "delete", "restore"]);

/** A person or an agent. Both write, comment, get assigned and show presence in the same way. */
export const actor = pgTable("actor", {
  id: uuid().primaryKey(),
  kind: actorKind().notNull(),
  name: text().notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  /** The person an agent works for. */
  ownerId: uuid("owner_id").references((): AnyPgColumn => actor.id),
  disabledAt: moment("disabled_at"),
  createdAt: moment("created_at").notNull().defaultNow(),
});

/** What every entity has in common. Each type adds its own columns in a table of its own. */
export const entity = pgTable(
  "entity",
  {
    id: uuid().primaryKey(),
    type: entityType().notNull(),
    version: integer().notNull(),
    /** Position in the change feed. Taken from `feed` under the write lock, see SyncService. */
    seq: bigint({ mode: "number" }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => actor.id),
    createdAt: moment("created_at").notNull(),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => actor.id),
    updatedAt: moment("updated_at").notNull(),
    deletedAt: moment("deleted_at"),
    /** Went into the trash because this other entity did. See `relations.ts` in the contracts. */
    deletedWith: uuid("deleted_with").references((): AnyPgColumn => entity.id),
  },
  (table) => [
    check("entity_trash", sql`${table.deletedWith} is null or ${table.deletedAt} is not null`),
    index("entity_seq").on(table.seq),
    index("entity_deleted").on(table.deletedAt).where(sql`${table.deletedAt} is not null`),
    index("entity_deleted_with").on(table.deletedWith),
  ],
);

/** Ids of what is gone for good. That is all that is left, for devices that still have a copy. */
export const erased = pgTable(
  "erased",
  { id: uuid().primaryKey(), seq: bigint({ mode: "number" }).notNull() },
  (table) => [index("erased_seq").on(table.seq)],
);

/*
 * Foreign keys follow `relations.ts` in the contracts, so that the database never holds a link into
 * nothing:
 * - What describes an entity goes with it: cascade.
 * - Links and members are emptied: set null.
 * - Parts have no rule. `eraseTree` removes them first, and the database refuses if it misses one.
 *
 * Triggers, which Drizzle does not know, make sure that every row and every link is of the right type:
 * see `check_types` in the migrations. A new type, or a link to several types, needs one as well.
 */
const cascade = { onDelete: "cascade" } as const;
const setNull = { onDelete: "set null" } as const;

const entityId = () =>
  uuid()
    .primaryKey()
    .references(() => entity.id, cascade);
const cents = (column: string) => bigint(column, { mode: "number" });
const day = (column: string) => date(column, { mode: "string" });
/** A moment that reads the same way it was written: as an ISO string in UTC. */
const isoMoment = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});
const closedAt = () => isoMoment("closed_at");
/** The same rule as in `closing.ts` in the contracts. */
const closes = (name: string, state: AnyPgColumn, at: AnyPgColumn, closed: readonly string[]) =>
  check(
    `${name}_closed`,
    sql`(${state} in (${sql.raw(closed.map((each) => `'${each}'`).join(", "))})) = (${at} is not null)`,
  );
const isPercent = (name: string, column: AnyPgColumn) =>
  check(`${name}_percent`, sql`${column} between 0 and 100`);

export const companyKind = pgEnum("company_kind", companyKinds);
export const company = pgTable("company", {
  id: entityId(),
  name: text().notNull(),
  kind: companyKind().notNull(),
  website: text().notNull(),
  email: text().notNull(),
  phone: text().notNull(),
  address: text().notNull(),
  vatId: text("vat_id").notNull(),
  notes: text().notNull(),
});
const companyId = () => uuid("company_id").references(() => company.id, setNull);

export const contact = pgTable(
  "contact",
  {
    id: entityId(),
    name: text().notNull(),
    companyId: companyId(),
    role: text().notNull(),
    email: text().notNull(),
    phone: text().notNull(),
    notes: text().notNull(),
  },
  (table) => [index("contact_company").on(table.companyId)],
);

export const opportunityStage = pgEnum("opportunity_stage", opportunityStages);
export const opportunity = pgTable(
  "opportunity",
  {
    id: entityId(),
    name: text().notNull(),
    stage: opportunityStage().notNull(),
    companyId: companyId(),
    contactId: uuid("contact_id").references(() => contact.id, setNull),
    ownerId: uuid("owner_id").references(() => actor.id),
    amount: cents("amount"),
    probability: integer(),
    closesOn: day("closes_on"),
    notes: text().notNull(),
    closedAt: closedAt(),
  },
  (table) => [
    closes("opportunity", table.stage, table.closedAt, closedStates.opportunity),
    isPercent("opportunity", table.probability),
    index("opportunity_company").on(table.companyId),
    index("opportunity_contact").on(table.contactId),
  ],
);

export const projectStatus = pgEnum("project_status", projectStatuses);
export const project = pgTable(
  "project",
  {
    id: entityId(),
    name: text().notNull(),
    status: projectStatus().notNull().default("active"),
    companyId: companyId(),
    ownerId: uuid("owner_id").references(() => actor.id),
    startsOn: day("starts_on"),
    dueOn: day("due_on"),
    notes: text().notNull(),
    closedAt: closedAt(),
  },
  (table) => [
    closes("project", table.status, table.closedAt, closedStates.project),
    index("project_company").on(table.companyId),
  ],
);
const projectId = () => uuid("project_id").references(() => project.id, setNull);

export const task = pgTable(
  "task",
  {
    id: entityId(),
    title: text().notNull(),
    status: taskStatus().notNull(),
    projectId: projectId(),
    aboutId: uuid("about_id").references(() => entity.id, setNull),
    assigneeId: uuid("assignee_id").references(() => actor.id),
    dueOn: day("due_on"),
    notes: text().notNull(),
    closedAt: closedAt(),
  },
  (table) => [
    closes("task", table.status, table.closedAt, closedStates.task),
    index("task_project").on(table.projectId),
    index("task_about").on(table.aboutId),
  ],
);

/** The title. The text itself is in `bodyUpdate`, like that of meetings and proposals. */
export const document = pgTable(
  "document",
  { id: entityId(), title: text().notNull(), projectId: projectId() },
  (table) => [index("document_project").on(table.projectId)],
);

export const meeting = pgTable(
  "meeting",
  {
    id: entityId(),
    title: text().notNull(),
    startsAt: isoMoment("starts_at"),
    endsAt: isoMoment("ends_at"),
    location: text().notNull(),
    companyId: companyId(),
    projectId: projectId(),
  },
  (table) => [
    index("meeting_company").on(table.companyId),
    index("meeting_project").on(table.projectId),
  ],
);

export const attendee = pgTable(
  "attendee",
  {
    id: entityId(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meeting.id),
    actorId: uuid("actor_id").references(() => actor.id),
    contactId: uuid("contact_id").references(() => contact.id),
  },
  (table) => [
    index("attendee_meeting").on(table.meetingId),
    index("attendee_contact").on(table.contactId),
    check("attendee_is_somebody", sql`num_nonnulls(${table.actorId}, ${table.contactId}) = 1`),
  ],
);

export const proposalStatus = pgEnum("proposal_status", proposalStatuses);
export const proposal = pgTable(
  "proposal",
  {
    id: entityId(),
    title: text().notNull(),
    status: proposalStatus().notNull(),
    opportunityId: uuid("opportunity_id").references(() => opportunity.id, setNull),
    companyId: companyId(),
    contactId: uuid("contact_id").references(() => contact.id, setNull),
    projectId: projectId(),
    sentOn: day("sent_on"),
    validUntil: day("valid_until"),
    closedAt: closedAt(),
  },
  (table) => [
    closes("proposal", table.status, table.closedAt, closedStates.proposal),
    index("proposal_opportunity").on(table.opportunityId),
    index("proposal_company").on(table.companyId),
    index("proposal_contact").on(table.contactId),
    index("proposal_project").on(table.projectId),
  ],
);

export const lineItem = pgTable(
  "line_item",
  {
    id: entityId(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposal.id),
    title: text().notNull(),
    description: text().notNull(),
    position: doublePrecision().notNull(),
    quantity: doublePrecision().notNull(),
    unit: text().notNull(),
    unitPrice: cents("unit_price").notNull(),
    taxRate: doublePrecision("tax_rate").notNull(),
  },
  (table) => [
    isPercent("line_item", table.taxRate),
    index("line_item_proposal").on(table.proposalId),
  ],
);

export const paymentDirection = pgEnum("payment_direction", paymentDirections);
export const paymentRhythm = pgEnum("payment_rhythm", paymentRhythms);
export const payment = pgTable(
  "payment",
  {
    id: entityId(),
    title: text().notNull(),
    direction: paymentDirection().notNull(),
    amount: cents("amount").notNull(),
    dueOn: day("due_on").notNull(),
    paidOn: day("paid_on"),
    rhythm: paymentRhythm().notNull(),
    repeatsUntil: day("repeats_until"),
    probability: integer().notNull(),
    companyId: companyId(),
    projectId: projectId(),
    proposalId: uuid("proposal_id").references(() => proposal.id, setNull),
    notes: text().notNull(),
  },
  (table) => [
    isPercent("payment", table.probability),
    check("payment_positive", sql`${table.amount} >= 0`),
    index("payment_company").on(table.companyId),
    index("payment_project").on(table.projectId),
    index("payment_proposal").on(table.proposalId),
  ],
);

export const balance = pgTable("balance", {
  id: entityId(),
  on: day("on").notNull(),
  amount: cents("amount").notNull(),
});

/** What people say about a file. The file itself is in S3, and what is known about it in `blob`. */
export const file = pgTable(
  "file",
  {
    id: entityId(),
    name: text().notNull(),
    description: text().notNull(),
    targetId: uuid("target_id").references(() => entity.id, setNull),
    /** Not a foreign key: the entry may arrive before the upload is finished. */
    hash: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    mimeType: text("mime_type").notNull(),
  },
  (table) => [index("file_hash").on(table.hash), index("file_target").on(table.targetId)],
);

export const readingState = pgEnum("reading_state", ["waiting", "done", "failed", "deleting"]);

/** An uploaded file, by its SHA-256 hash. Also the list of files that still have to be read. */
export const blob = pgTable("blob", {
  hash: text().primaryKey(),
  size: bigint({ mode: "number" }).notNull(),
  state: readingState().notNull().default("waiting"),
  attempts: integer().notNull().default(0),
  text: text().notNull().default(""),
  preview: boolean().notNull().default(false),
  uploadedAt: moment("uploaded_at").notNull().defaultNow(),
});

export const comment = pgTable(
  "comment",
  {
    id: entityId(),
    targetId: uuid("target_id")
      .notNull()
      .references(() => entity.id),
    body: text().notNull(),
    blockId: text("block_id"),
    quote: text().notNull().default(""),
  },
  (table) => [index("comment_target").on(table.targetId)],
);

export const notificationReason = pgEnum("notification_reason", notificationReasons);
export const notification = pgTable(
  "notification",
  {
    id: entityId(),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => actor.id),
    reason: notificationReason().notNull(),
    aboutId: uuid("about_id")
      .notNull()
      .references(() => entity.id),
    commentId: uuid("comment_id").references(() => comment.id),
    byId: uuid("by_id")
      .notNull()
      .references(() => actor.id),
    done: boolean().notNull(),
  },
  (table) => [
    index("notification_recipient").on(table.recipientId),
    index("notification_about").on(table.aboutId),
    index("notification_comment").on(table.commentId),
  ],
);

/**
 * The text of an entity: the Yjs updates that make it up. They are merged into one row now and then.
 * A merged row takes the newest `seq`, so that every client gets it and nobody misses anything.
 */
export const bodyUpdate = pgTable(
  "body_update",
  {
    seq: bigint({ mode: "number" }).primaryKey(),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    update: bytes().notNull(),
  },
  (table) => [index("body_update_entity").on(table.entityId)],
);

/** Which actor is behind a Yjs client. This is how the history knows who wrote what. */
export const bodyAuthor = pgTable(
  "body_author",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    clientId: bigint("client_id", { mode: "number" }).notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    /** How much of this client's writing has arrived. Reveals updates that were sent twice. */
    clock: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityId, table.clientId] })],
);

/** The history. Only the newest entry of an entity still changes, see `joins` in history.ts. */
export const entityVersion = pgTable(
  "entity_version",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    version: integer().notNull(),
    operation: operation().notNull(),
    changes: jsonb().$type<EntityVersion["changes"]>().notNull(),
    startedAt: moment("started_at").notNull(),
    endedAt: moment("ended_at").notNull(),
    data: jsonb().$type<EntityData>().notNull(),
    /** The text at the end of this entry. Null for the newest entry: that is the current text. */
    body: bytes(),
  },
  (table) => [primaryKey({ columns: [table.entityId, table.version] })],
);

/**
 * Mutations already handled, so that a retry after a lost response has no second effect. Edits of a
 * body are not listed: applying them twice changes nothing.
 */
export const mutation = pgTable("mutation", {
  id: uuid().primaryKey(),
  actorId: uuid("actor_id")
    .notNull()
    .references(() => actor.id),
  /** Null when the mutation was applied. */
  rejection: text(),
  at: moment("at").notNull().defaultNow(),
});

export const feed = pgSequence("feed");

/** A single row. The epoch tells clients whether their cursor belongs to this database. */
export const feedState = pgTable("feed_state", { epoch: uuid().primaryKey().defaultRandom() });

/** How to reach a person's agent. */
export const agentConnection = pgTable("agent_connection", {
  agentId: uuid("agent_id")
    .primaryKey()
    .references(() => actor.id),
  webhookUrl: text("webhook_url").notNull(),
  /** Has to be sent along, so it cannot be hashed. All it can do is start the agent. */
  webhookToken: text("webhook_token").notNull(),
  lastCalledAt: moment("last_called_at"),
  problem: text(),
});

export const requestState = pgEnum("request_state", [
  "waiting",
  "called",
  "working",
  "done",
  "failed",
]);

/** A comment that asks an agent for something. Saved together with the comment, so none gets lost. */
export const agentRequest = pgTable(
  "agent_request",
  {
    commentId: uuid("comment_id")
      .primaryKey()
      .references(() => entity.id, cascade),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => actor.id),
    state: requestState().notNull().default("waiting"),
    attempts: integer().notNull().default(0),
    /** When to call, call again, or give up waiting for the agent. */
    dueAt: moment("due_at").notNull().defaultNow(),
    problem: text(),
    sessionUrl: text("session_url"),
  },
  (table) => [index("agent_request_due").on(table.state, table.dueAt)],
);

/** Which state of an entity the search knows. */
export const searchState = pgTable("search_state", {
  entityId: uuid("entity_id")
    .primaryKey()
    .references(() => entity.id, cascade),
  seq: bigint({ mode: "number" }).notNull(),
});

export const VECTOR_SIZE = 512;

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/** What the search looks through: every entity, cut into passages. */
export const passage = pgTable(
  "passage",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id, cascade),
    /** Position in the entity. The picture itself is at -1. */
    part: integer().notNull(),
    title: text().notNull(),
    text: text().notNull(),
    words: tsvector()
      .notNull()
      .generatedAlwaysAs(
        sql`setweight(to_tsvector('german', title), 'A') || setweight(to_tsvector('english', title), 'A')
          || to_tsvector('german', text) || to_tsvector('english', text)`,
      ),
    /** The meaning, as numbers. Null until the model gets to it. */
    meaning: halfvec({ dimensions: VECTOR_SIZE }),
    /** The model could not deal with this passage. */
    failed: boolean().notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.entityId, table.part] }),
    index("passage_words").using("gin", table.words),
    index("passage_title_letters").using("gin", table.title.op("gin_trgm_ops")),
    index("passage_text_letters").using("gin", table.text.op("gin_trgm_ops")),
  ],
);
