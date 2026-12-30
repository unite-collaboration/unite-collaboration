import { Injectable } from "@nestjs/common";
import {
  type Actor,
  allRelations,
  type Entity,
  type EntityType,
  entityDefinitions,
} from "@unite/contracts";
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { comment, entity, notification } from "../database/schema.js";
import { columnOf, tableOf, toEntities } from "./entity-tables.js";
import { isVisibleTo } from "./visibility.js";

export interface EntityFilter {
  type: EntityType;
  text?: string | undefined;
  status?: string | undefined;
  /** Points to this entity in any of its fields. */
  linkedTo?: string | undefined;
  /** Actor responsible for it. */
  responsibleId?: string | undefined;
  /** Due on this day or earlier. */
  dueUntil?: string | undefined;
  /** Only what was deleted and can still be restored. */
  trash?: boolean | undefined;
  /** What it is called where it came from. */
  externalId?: string | undefined;
  /** Everything that came with one import. */
  importId?: string | undefined;
  /** How many to leave out, to read on. */
  offset?: number | undefined;
}

export interface KnownEntity {
  id: string;
  type: EntityType;
  version: number;
  deletedAt: Date | null;
}

export const LIMIT = 100;
const EVERYTHING = 100_000;
const TEXT_FIELDS = [
  "title",
  "name",
  "statement",
  "notes",
  "description",
  "email",
  "number",
  "body",
];
const STATUS_FIELDS = ["status", "stage", "kind", "category", "occasion"];
const DUE_FIELDS = ["dueOn"];
const RESPONSIBLE_FIELDS = ["assigneeId", "ownerId", "actorId"];

/** Server-side reads, each as somebody in particular. Browsers do not need them: they query their own synced copy. */
@Injectable()
export class EntitiesService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  /** Finds deleted entities too, so that they can be inspected and restored. */
  async get(reader: Actor, id: string): Promise<Entity | undefined> {
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(entity)
        .where(and(eq(entity.id, id), ne(entity.type, "notification"), isVisibleTo(reader)));
      const [found] = await toEntities(tx, rows);
      return found;
    });
  }

  /** Most recently changed first. */
  find(reader: Actor, filter: EntityFilter): Promise<Entity[]> {
    const { type, text, status, linkedTo, responsibleId, dueUntil, trash, offset } = filter;
    const { externalId, importId } = filter;
    return this.select(
      reader,
      type,
      and(
        text === undefined ? undefined : any(type, TEXT_FIELDS, (column) => contains(column, text)),
        status === undefined ? undefined : any(type, STATUS_FIELDS, (column) => is(column, status)),
        responsibleId === undefined
          ? undefined
          : any(type, RESPONSIBLE_FIELDS, (column) => eq(column, responsibleId)),
        dueUntil === undefined
          ? undefined
          : any(type, DUE_FIELDS, (column) => lte(column, dueUntil)),
        linkedTo === undefined ? undefined : pointsTo(type, linkedTo),
        externalId === undefined ? undefined : eq(entity.externalId, externalId),
        importId === undefined ? undefined : eq(entity.importId, importId),
      ),
      trash,
      LIMIT,
      offset,
    );
  }

  /** What came here before with one of these names, also if it is in the trash. */
  async byExternalId(reader: Actor, externalIds: string[]) {
    if (!externalIds.length) return new Map<string, KnownEntity>();
    const rows = await this.db
      .select({
        id: entity.id,
        type: entity.type,
        version: entity.version,
        deletedAt: entity.deletedAt,
        externalId: entity.externalId,
      })
      .from(entity)
      // One value for all of them: a file can bring more than a query may have.
      .where(and(sql`${entity.externalId} = any(${sql.param(externalIds)})`, isVisibleTo(reader)));
    return new Map(rows.map((row) => [row.externalId ?? "", row]));
  }

  /** Several at once, without those that do not exist or are in the trash. */
  /** Only what everybody can see, whoever asks: for what ends up where all can read it. */
  async severalForAll(ids: string[]): Promise<Entity[]> {
    if (!ids.length) return [];
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(entity)
        .where(and(inArray(entity.id, ids), isNull(entity.deletedAt), isNull(entity.audience)));
      return toEntities(tx, rows);
    });
  }

  /** Everything of a type that points to an entity. */
  linkedTo(reader: Actor, type: EntityType, id: string) {
    return this.select(reader, type, pointsTo(type, id), false, EVERYTHING);
  }

  comments(reader: Actor, targetId: string) {
    return this.select(reader, "comment", eq(comment.targetId, targetId));
  }

  /** What an actor has not dealt with yet. An agent looks after the inbox of its owner. */
  inbox(reader: Actor) {
    const recipient = eq(notification.recipientId, reader.ownerId ?? reader.id);
    return this.select(reader, "notification", and(recipient, eq(notification.done, false)));
  }

  all(reader: Actor, type: EntityType) {
    return this.select(reader, type, undefined, false, EVERYTHING);
  }

  private select(
    reader: Actor,
    type: EntityType,
    condition: SQL | undefined,
    trash = false,
    limit = LIMIT,
    offset = 0,
  ) {
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ entity })
        .from(entity)
        .innerJoin(tableOf(type), eq(tableOf(type).id, entity.id))
        .where(
          and(
            trash ? isNotNull(entity.deletedAt) : isNull(entity.deletedAt),
            condition,
            isVisibleTo(reader),
          ),
        )
        .orderBy(desc(entity.updatedAt), desc(entity.seq))
        .limit(limit)
        .offset(offset);
      return toEntities(
        tx,
        rows.map((row) => row.entity),
      );
    });
  }
}

type Column = ReturnType<typeof columnOf>;

/** True if one of the fields fits. Nothing fits if the type has none of them. */
function any(type: EntityType, fields: string[], condition: (column: Column) => SQL) {
  const known = entityDefinitions[type].create.shape;
  const conditions = fields
    .filter((field) => field in known)
    .map((field) => condition(columnOf(type, field)));
  return conditions.length ? or(...conditions) : sql`false`;
}

const pointsTo = (type: EntityType, id: string) =>
  any(
    type,
    allRelations.filter((relation) => relation.type === type).map(({ field }) => field),
    (column) => eq(column, id),
  );

// As text: the database would call an unknown status an error.
const is = (column: Column, value: string) => sql`${column}::text = ${value}`;

const contains = (column: Column, text: string) =>
  ilike(column, `%${text.replace(/[\\%_]/g, "\\$&")}%`);
