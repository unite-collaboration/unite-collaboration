import type { EntityData, EntityType } from "@unite/contracts";
import type { Transaction } from "../database/database.js";
import { entity, entityVersion } from "../database/schema.js";
import { insertData } from "./entity-tables.js";
import { nextSeq } from "./feed.js";

/** Writes a new entity with the first entry of its history. Returns false if the id is taken. */
export async function insertEntity(
  tx: Transaction,
  actorId: string,
  type: EntityType,
  id: string,
  data: EntityData,
  audience: string | null = null,
): Promise<boolean> {
  const now = new Date();
  const inserted = await tx
    .insert(entity)
    .values({
      id,
      type,
      version: 1,
      seq: nextSeq,
      createdBy: actorId,
      createdAt: now,
      updatedBy: actorId,
      updatedAt: now,
      audience,
    })
    .onConflictDoNothing()
    .returning({ id: entity.id });
  if (!inserted.length) return false;
  await insertData(tx, type, id, data);
  await tx.insert(entityVersion).values({
    entityId: id,
    version: 1,
    operation: "create",
    changes: [{ actorId, fields: Object.keys(data) }],
    startedAt: now,
    endedAt: now,
    data,
  });
  return true;
}
