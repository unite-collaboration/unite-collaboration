import { type EntityData, entityTypes, taskStatuses } from "@unite/contracts";
import {
  bigint,
  date,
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

/** Every state an entity ever had. Rows are only ever added. */
export const entityVersion = pgTable(
  "entity_version",
  {
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entity.id),
    version: integer().notNull(),
    operation: operation().notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actor.id),
    at: moment("at").notNull(),
    changed: text().array().notNull(),
    data: jsonb().$type<EntityData>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityId, table.version] })],
);

/** Mutations already handled, so that a retry after a lost response has no second effect. */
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
