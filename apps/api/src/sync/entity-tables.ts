import { type Entity, type EntityData, type EntityType, entityTypes } from "@unite/contracts";
import { eq, inArray } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import { comment, document, type entity, project, task } from "../database/schema.js";

export type EntityRow = typeof entity.$inferSelect;

/** The table with the type's own columns. Column names match the field names in the contracts. */
const tables = { project, task, document, comment } satisfies Record<EntityType, PgTable>;

// Drizzle cannot type a query on "one of these tables". This file is the only place that has to
// know; everything around it works with checked EntityData.
type AnyEntityTable = typeof project;
const tableOf = (type: EntityType) => tables[type] as unknown as AnyEntityTable;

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
  return rows.map((row) => {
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
      data,
    };
  });
}
