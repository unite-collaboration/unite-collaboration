import type { EntityData, EntityType, Origin } from "@unite/contracts";
import type { Transaction } from "../database/database.js";
import { entity, entityVersion } from "../database/schema.js";
import type { Moments } from "./dates.js";
import { insertData } from "./entity-tables.js";
import { nextSeq } from "./feed.js";

/**
 * Writes a new entity with the first entry of its history, which says when it came here, also if the
 * entity itself is older. Returns false if the id is taken.
 */
export async function insertEntity(
  tx: Transaction,
  actorId: string,
  type: EntityType,
  id: string,
  data: EntityData,
  audience: string | null = null,
  dates?: Moments,
  origin: Origin = {},
): Promise<boolean> {
  const now = new Date();
  const inserted = await tx
    .insert(entity)
    .values({
      id,
      type,
      version: 1,
      seq: nextSeq,
      createdBy: origin.createdById ?? actorId,
      createdAt: dates?.createdAt ?? now,
      updatedBy: actorId,
      updatedAt: dates?.updatedAt ?? now,
      audience,
      externalId: origin.externalId ?? null,
      sourceUrl: origin.sourceUrl ?? null,
      importId: origin.importId ?? null,
    })
    .onConflictDoNothing({ target: entity.id })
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
