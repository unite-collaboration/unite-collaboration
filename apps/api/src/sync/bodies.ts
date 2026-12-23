import type { PullResponse } from "@unite/contracts";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import type * as Y from "yjs";
import type { Transaction } from "../database/database.js";
import { bodyAuthor, bodyUpdate } from "../database/schema.js";
import { clocksIn, loadBody, mergeUpdates } from "../documents/body.js";

const MAX_UPDATES = 100;
const PAGE_BYTES = 4_000_000;

export async function currentBody(tx: Transaction, entityId: string): Promise<Y.Doc> {
  const rows = await tx.select().from(bodyUpdate).where(eq(bodyUpdate.entityId, entityId));
  return loadBody(rows.map(({ update }) => update));
}

/**
 * Notes who wrote the update. Returns false if all of it is known already, because a client sent it
 * again.
 */
export async function noteAuthor(
  tx: Transaction,
  entityId: string,
  actorId: string,
  update: Uint8Array,
): Promise<boolean> {
  const clocks = clocksIn(update);
  // Deleting adds nothing to any clock, so it cannot be recognized. Repeating it does no harm.
  if (!clocks.size) return true;
  const known = await tx
    .select()
    .from(bodyAuthor)
    .where(
      and(eq(bodyAuthor.entityId, entityId), inArray(bodyAuthor.clientId, [...clocks.keys()])),
    );
  const knownClocks = new Map(known.map(({ clientId, clock }) => [clientId, clock]));
  const news = [...clocks].filter(([clientId, clock]) => clock > (knownClocks.get(clientId) ?? 0));
  if (!news.length) return false;
  await tx
    .insert(bodyAuthor)
    .values(news.map(([clientId, clock]) => ({ entityId, clientId, actorId, clock })))
    .onConflictDoUpdate({
      target: [bodyAuthor.entityId, bodyAuthor.clientId],
      set: { clock: sql`excluded.clock` },
    });
  return true;
}

/**
 * With `isFinal`, everything becomes one update, and what was replaced is gone for good. Otherwise, that only
 * happens now and then.
 */
export async function appendUpdate(
  tx: Transaction,
  entityId: string,
  seq: number,
  update: Uint8Array,
  isFinal = false,
) {
  const rows = await tx
    .select({ seq: bodyUpdate.seq })
    .from(bodyUpdate)
    .where(eq(bodyUpdate.entityId, entityId));
  let merged: Buffer = Buffer.from(update);
  if (rows.length >= MAX_UPDATES || (isFinal && rows.length)) {
    const old = await tx
      .delete(bodyUpdate)
      .where(eq(bodyUpdate.entityId, entityId))
      .returning({ update: bodyUpdate.update });
    merged = mergeUpdates([...old.map((row) => row.update), update]);
  }
  await tx.insert(bodyUpdate).values({ seq, entityId, update: merged });
}

export async function authorsOf(tx: Transaction, entityId: string): Promise<Map<number, string>> {
  const rows = await tx.select().from(bodyAuthor).where(eq(bodyAuthor.entityId, entityId));
  return new Map(rows.map(({ clientId, actorId }) => [clientId, actorId]));
}

/** The next updates after `from`, and the position up to which they are complete. */
export async function updatesAfter(tx: Transaction, from: number, head: number) {
  const sizes = tx
    .select({
      seq: bodyUpdate.seq,
      before: sql<string>`sum(octet_length(${bodyUpdate.update})) over (order by ${bodyUpdate.seq})
        - octet_length(${bodyUpdate.update})`.as("before"),
    })
    .from(bodyUpdate)
    .where(gt(bodyUpdate.seq, from))
    .as("sizes");
  const page = await tx
    .select({
      seq: bodyUpdate.seq,
      entityId: bodyUpdate.entityId,
      update: bodyUpdate.update,
      last: sql<number>`(select max(${bodyUpdate.seq}) from ${bodyUpdate})`.mapWith(Number),
    })
    .from(sizes)
    .innerJoin(bodyUpdate, eq(bodyUpdate.seq, sizes.seq))
    // The first update always fits, however large it is.
    .where(sql`${sizes.before} < ${PAGE_BYTES}`)
    .orderBy(asc(bodyUpdate.seq));
  const end = page.at(-1);
  return { rows: page, completeTo: end && end.seq < end.last ? end.seq : head };
}

export const toEdits = (rows: { entityId: string; update: Buffer }[]): PullResponse["edits"] =>
  rows.map(({ entityId, update }) => ({ entityId, update: update.toString("base64") }));
