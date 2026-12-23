import type { Actor, EntityData, EntityDataByType, EntityType, Origin } from "@unite/contracts";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { actor, entity } from "../database/schema.js";
import type { EntityRow } from "./entity-tables.js";
import { Rejection } from "./rejection.js";

/** Whether a record can be from where somebody says it is. */
export async function checkOrigin(
  tx: Transaction,
  id: string,
  origin: Origin = {},
  by?: Pick<Actor, "id">,
) {
  const { externalId, createdById, importId } = origin;
  if (externalId) {
    const [taken] = await tx
      .select({ id: entity.id })
      .from(entity)
      .where(and(eq(entity.externalId, externalId), ne(entity.id, id)));
    if (taken) throw new Rejection("Another record has this externalId already");
  }
  if (createdById && createdById !== by?.id) {
    // Nobody can put words into the mouth of others without it being plain to see, nor can an agent
    // into that of the person it works for.
    if (!importId) throw new Rejection("createdById of somebody else needs an importId");
    const [author] = await tx.select().from(actor).where(eq(actor.id, createdById));
    if (!author) throw new Rejection("createdById is no member");
  }
}

/** What is different from before. */
export function originChanges(
  current: EntityRow,
  { externalId, sourceUrl }: Pick<Origin, "externalId" | "sourceUrl"> = {},
) {
  return {
    ...(externalId !== undefined && externalId !== current.externalId && { externalId }),
    ...(sourceUrl !== undefined && sourceUrl !== current.sourceUrl && { sourceUrl }),
  };
}

/** An idea can only become accepted if there is a project or a task that it leads to. */
export async function isAccepted(
  tx: Transaction,
  id: string,
  type: EntityType,
  data: EntityData,
  before?: EntityData,
): Promise<boolean> {
  if (type !== "idea") return true;
  const statusOf = (each?: EntityData) => (each as EntityDataByType["idea"] | undefined)?.status;
  if (statusOf(data) !== "accepted" || statusOf(before) === "accepted") return true;
  const { rows } = await tx.execute(sql`
    select from entity target join (
      select link.from_id as id, link.id as via from reference link where link.to_id = ${id}
      union all select link.to_id, link.id from reference link where link.from_id = ${id}
      union all select task.id, task.id from task where task.about_id = ${id}
    ) found on found.id = target.id join entity via on via.id = found.via
    where target.type in ('project', 'task') and target.deleted_at is null and via.deleted_at is null
    limit 1`);
  return rows.length > 0;
}
