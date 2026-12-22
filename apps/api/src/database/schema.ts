import { type EntityData, type EntityVersion, entityTypes, taskStatuses } from "@unite/contracts";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  date,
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
  },
  (table) => [index("entity_seq").on(table.seq)],
);

const entityId = () =>
  uuid()
    .primaryKey()
    .references(() => entity.id);

export const project = pgTable("project", {
  id: entityId(),
  name: text().notNull(),
  notes: text().notNull(),
});

export const task = pgTable("task", {
  id: entityId(),
  title: text().notNull(),
  status: taskStatus().notNull(),
  projectId: uuid("project_id").references(() => project.id),
  assigneeId: uuid("assignee_id").references(() => actor.id),
  dueOn: date("due_on", { mode: "string" }),
  notes: text().notNull(),
});

/** The title. The text itself is in `bodyUpdate`. */
export const document = pgTable("document", { id: entityId(), title: text().notNull() });

/** What people say about a file. The file itself is in S3, and what is known about it in `blob`. */
export const file = pgTable(
  "file",
  {
    id: entityId(),
    name: text().notNull(),
    description: text().notNull(),
    targetId: uuid("target_id").references(() => entity.id),
    /** Not a foreign key: the entry may arrive before the upload is finished. */
    hash: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    mimeType: text("mime_type").notNull(),
  },
  (table) => [index("file_hash").on(table.hash)],
);

export const readingState = pgEnum("reading_state", ["waiting", "done", "failed"]);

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
  },
  (table) => [index("comment_target").on(table.targetId)],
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
      .references(() => entity.id),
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
      .references(() => entity.id),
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
      .references(() => entity.id),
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
      .references(() => entity.id),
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
    .references(() => entity.id),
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
      .references(() => entity.id),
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
