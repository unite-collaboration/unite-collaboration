import {
  type EntityData,
  type EntityType,
  lastPosition,
  SETTINGS_ID,
  withMentions,
} from "@unite/contracts";
import { eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "../database/database.js";
import { actor, comment, entity, lineItem, proposal, settings, task } from "../database/schema.js";
import { lockFeed, nextSeq } from "./feed.js";
import { insertEntity } from "./insert.js";
import { Rejection } from "./rejection.js";

/** Fills in what a new entity leaves open and only the server knows for sure. */
export async function complete<T extends EntityData>(
  tx: Transaction,
  type: EntityType,
  given: object,
  data: T,
): Promise<T> {
  const result = { ...data };
  if (type === "task" && !("position" in given)) {
    const [last] = await tx
      .select({ position: sql<string | null>`max(${task.position})` })
      .from(task);
    Object.assign(result, { position: lastPosition(last?.position ? [last.position] : []) });
  }
  if (type === "line_item" && "proposalId" in data) {
    if (!("position" in given)) {
      const [last] = await tx
        .select({ position: sql<string | null>`max(${lineItem.position})` })
        .from(lineItem)
        .where(eq(lineItem.proposalId, data.proposalId as string));
      Object.assign(result, { position: lastPosition(last?.position ? [last.position] : []) });
    }
    if (!("taxRate" in given)) Object.assign(result, { taxRate: (await readSettings(tx)).taxRate });
  }
  if (type === "proposal") Object.assign(result, { number: await nextProposalNumber(tx) });
  return result;
}

/** What has to be true between fields, or between an entity and the one it belongs to. */
export async function tidy<T extends EntityData>(
  tx: Transaction,
  data: T,
  before?: EntityData,
): Promise<T> {
  let result = data;
  if ("parentId" in data && data.parentId) {
    const [parent] = await tx.select().from(comment).where(eq(comment.id, data.parentId));
    if (parent) {
      // An answer to an answer belongs to the same thread, and a thread is about one thing.
      const { parentId, targetId } = parent;
      result = { ...result, parentId: parentId ?? data.parentId, targetId };
    }
    if (data.resolvedAt) throw new Rejection("Only a whole thread can be settled, not an answer");
  }
  if ("recurringId" in data && data.recurringId && !data.recurringOn) {
    throw new Rejection("recurringOn is missing: which date of the recurring payment is this?");
  }
  if ("mentions" in data) {
    const known = before && "mentions" in before ? before.mentions : [];
    result = withMentions(result, await membersIn(tx), known);
  }
  return result;
}

const membersIn = async (tx: Transaction) =>
  (await tx.select().from(actor)).map(({ id, kind, name, ownerId, disabledAt }) => ({
    id,
    kind,
    name,
    ownerId,
    disabled: disabledAt !== null,
  }));

async function readSettings(tx: Transaction) {
  const [found] = await tx.select().from(settings);
  if (!found) throw new Error("The settings are missing");
  return found;
}

/** The next one that is free: somebody may have set the counter back. Gaps are never filled. */
async function nextProposalNumber(tx: Transaction): Promise<number> {
  const { nextProposalNumber: next } = await readSettings(tx);
  const { rows } = await tx.execute<{ number: number }>(sql`
    select "number" from generate_series(${next}::int, ${next}::int + (select count(*) from ${proposal})::int) "number"
    where not exists (select from ${proposal} where ${proposal.number} = "number"."number")
    order by "number" limit 1`);
  const number = rows[0]?.number ?? next;
  // Counting is not an edit, so the history does not list it.
  await tx.update(settings).set({ nextProposalNumber: number + 1 });
  await tx.update(entity).set({ seq: nextSeq }).where(eq(entity.id, SETTINGS_ID));
  return number;
}

/** A new workspace starts with these. */
export async function ensureSettings(db: Database, actorId: string) {
  await db.transaction(async (tx) => {
    await lockFeed(tx);
    const data = { currency: "EUR", taxRate: 20, nextProposalNumber: 1 };
    await insertEntity(tx, actorId, "settings", SETTINGS_ID, data);
  });
}
