import {
  type AgentRequest,
  type Entity,
  type EntityData,
  type EntityType,
  EXCERPT_LENGTH,
  entityTypes,
  type FileContent,
} from "@unite/contracts";
import { eq, getTableColumns, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import {
  agentRequest,
  asset,
  attendee,
  automation,
  blob,
  category,
  comment,
  company,
  contact,
  conversation,
  designSystem,
  document,
  type entity,
  expense,
  feedback,
  file,
  goal,
  idea,
  income,
  invoice,
  lineItem,
  meeting,
  message,
  notification,
  opportunity,
  opportunityContact,
  participant,
  project,
  proposal,
  reference,
  run,
  settings,
  task,
  template,
  transcript,
  view,
} from "../database/schema.js";

export type EntityRow = typeof entity.$inferSelect;

/** The table with the type's own columns. Column names match the field names in the contracts. */
const tables = {
  company,
  contact,
  opportunity,
  opportunity_contact: opportunityContact,
  goal,
  project,
  task,
  document,
  meeting,
  attendee,
  transcript,
  idea,
  feedback,
  automation,
  run,
  reference,
  proposal,
  income,
  expense,
  invoice,
  line_item: lineItem,
  category,
  design_system: designSystem,
  template,
  asset,
  settings,
  view,
  conversation,
  participant,
  message,
  file,
  comment,
  notification,
} satisfies Record<EntityType, PgTable>;

// Drizzle cannot type a query on "one of these tables". This file is the only place that has to
// know; everything around it works with checked EntityData.
type AnyEntityTable = typeof project;
export const tableOf = (type: EntityType) => tables[type] as unknown as AnyEntityTable;

/** The column of a field, for queries that work with any type. */
export function columnOf(type: EntityType, field: string): AnyPgColumn {
  const column = getTableColumns(tables[type] as PgTable)[field];
  if (!column) throw new Error(`${type} has no field ${field}`);
  return column as AnyPgColumn;
}

export async function readData(tx: Transaction, type: EntityType, ids: string[]) {
  const table = tableOf(type);
  const rows = ids.length ? await tx.select().from(table).where(inArray(table.id, ids)) : [];
  return new Map(rows.map(({ id, ...data }) => [id, data as EntityData]));
}

export async function insertData(tx: Transaction, type: EntityType, id: string, data: EntityData) {
  await tx.insert(tableOf(type)).values({ id, ...data } as typeof project.$inferInsert);
}

export async function updateData(tx: Transaction, type: EntityType, id: string, data: EntityData) {
  const table = tableOf(type);
  if (!Object.keys(data).length) return;
  await tx
    .update(table)
    .set(data as Partial<typeof project.$inferInsert>)
    .where(eq(table.id, id));
}

/** Adds the type's own fields to rows of the common table, keeping their order. */
export async function toEntities(tx: Transaction, rows: EntityRow[]): Promise<Entity[]> {
  const dataById = new Map<string, EntityData>();
  for (const type of entityTypes) {
    const ids = rows.filter((row) => row.type === type).map((row) => row.id);
    for (const [id, data] of await readData(tx, type, ids)) dataById.set(id, data);
  }
  const idsOf = (type: EntityType) => rows.filter((row) => row.type === type).map(({ id }) => id);
  const contents = await readContents(tx, idsOf("file"));
  const requests = await readRequests(tx, [
    ...idsOf("comment"),
    ...idsOf("message"),
    ...idsOf("task"),
    ...idsOf("run"),
  ]);
  return rows.map((row) => {
    const content = contents.get(row.id);
    const request = requests.get(row.id);
    const data = dataById.get(row.id);
    if (!data) throw new Error(`Entity ${row.id} has no ${row.type} row`);
    return {
      id: row.id,
      type: row.type,
      version: row.version,
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt.toISOString(),
      deleted: row.deletedAt !== null,
      ...(row.deletedWith && { deletedWith: row.deletedWith }),
      ...(row.externalId !== null && { externalId: row.externalId }),
      ...(row.sourceUrl !== null && { sourceUrl: row.sourceUrl }),
      ...(row.importId !== null && { importId: row.importId }),
      data,
      ...(content && { content }),
      ...(request && { request }),
    };
  });
}

async function readContents(tx: Transaction, ids: string[]): Promise<Map<string, FileContent>> {
  if (!ids.length) return new Map();
  const rows = await tx
    .select({
      id: file.id,
      state: sql<
        FileContent["state"]
      >`coalesce(nullif(${blob.state}::text, 'deleting'), 'missing')`,
      text: sql<string>`coalesce(left(${blob.text}, ${EXCERPT_LENGTH}), '')`,
      preview: sql<boolean>`coalesce(${blob.preview}, false)`,
    })
    .from(file)
    .leftJoin(blob, eq(blob.hash, file.hash))
    .where(inArray(file.id, ids));
  return new Map(rows.map(({ id, ...content }) => [id, content]));
}

async function readRequests(tx: Transaction, ids: string[]): Promise<Map<string, AgentRequest>> {
  if (!ids.length) return new Map();
  const rows = await tx.select().from(agentRequest).where(inArray(agentRequest.entityId, ids));
  return new Map(
    rows.map(({ entityId, agentId, state, problem, sessionUrl, answer, taskId, needsYou }) => [
      entityId,
      {
        agentId,
        state,
        problem,
        sessionUrl,
        ...(answer !== null && { answer }),
        ...(taskId && { taskId }),
        ...(needsYou && { needsYou }),
      },
    ]),
  );
}
