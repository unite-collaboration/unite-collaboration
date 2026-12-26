import {
  type Actor,
  allRelations,
  type EntityData,
  type EntityType,
  entityTypes,
  linksOf,
  type Relation,
} from "@unite/contracts";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { blob, entity, erased, file } from "../database/schema.js";
import { columnOf, type EntityRow, readData, tableOf } from "./entity-tables.js";
import { nextSeq } from "./feed.js";
import { Rejection } from "./rejection.js";
import { isVisibleTo } from "./visibility.js";

/*
 * What happens to everything else when an entity is deleted, restored or erased. The rules are in
 * `relations.ts` in the contracts. Call these functions only under the write lock.
 */

interface Referrer extends Record<string, unknown> {
  id: string;
  kind: Relation["kind"];
  deleted: boolean;
  deleted_with: string | null;
  import_id: string | null;
}

/**
 * Everything that points to one of the entities. All that was said in a conversation is part of it, also
 * a file whose message is gone: without the conversation, nobody could ever see it again.
 */
export async function referrersOf(tx: Transaction, ids: string[]): Promise<Referrer[]> {
  if (!ids.length) return [];
  const list = sql`${sql.param(ids)}::uuid[]`;
  const links = allRelations.map(
    ({ type, field, kind }) =>
      sql`select ${tableOf(type).id} as id, ${kind}::text as kind from ${tableOf(type)}
        where ${columnOf(type, field)} = any(${list})`,
  );
  links.push(
    sql`select id, 'part' as kind from entity where audience = any(${list}) and id <> audience`,
  );
  const { rows } = await tx.execute<Referrer>(sql`
    select link.id, link.kind, entity.deleted_at is not null as deleted, entity.deleted_with,
      entity.import_id
    from (${sql.join(links, sql` union all `)}) link join entity on entity.id = link.id`);
  return rows;
}

/** Collects what hangs on an entity, directly or through others. */
async function collect(tx: Transaction, start: string, follows: (referrer: Referrer) => boolean) {
  const found = new Set([start]);
  for (let next = [start]; next.length; ) {
    const referrers = (await referrersOf(tx, next)).filter(follows);
    next = [...new Set(referrers.map(({ id }) => id))].filter((id) => !found.has(id));
    for (const id of next) found.add(id);
  }
  return found;
}

/**
 * Puts the parts and members of an entity into the trash with it. With `importId`, members that did not
 * come with that import stay.
 */
export async function trashTree(tx: Transaction, id: string, importId?: string) {
  const goes = ({ kind, import_id }: Referrer) =>
    kind === "part" || (kind === "member" && (!importId || import_id === importId));
  const tree = await collect(tx, id, (referrer) => goes(referrer) && !referrer.deleted);
  tree.delete(id);
  if (!tree.size) return;
  await tx
    .update(entity)
    .set({ deletedAt: sql`now()`, deletedWith: id, seq: nextSeq })
    .where(inArray(entity.id, [...tree]));
}

/** Brings back an entity and what went into the trash together with it. */
export async function restoreTree(tx: Transaction, { id, deletedWith }: EntityRow) {
  const root = deletedWith ?? id;
  const tree = await collect(
    tx,
    id,
    (referrer) => referrer.kind !== "link" && referrer.deleted_with === root,
  );
  const rows = await tx
    .update(entity)
    .set({ deletedAt: null, deletedWith: null, seq: nextSeq })
    .where(inArray(entity.id, [...tree]))
    .returning();
  // Some are also part of something else that is still in the trash, so they wait for that.
  for (const row of rows) {
    const whole = await trashedWholeOf(tx, row);
    if (whole) await trashWith(tx, row.id, whole);
  }
}

export const trashWith = (tx: Transaction, id: string, whole: EntityRow) =>
  tx
    .update(entity)
    .set({ deletedAt: whole.deletedAt, deletedWith: whole.deletedWith ?? whole.id, seq: nextSeq })
    .where(eq(entity.id, id));

/** The entity in the trash without which this one makes no sense, if there is one. */
export async function trashedWholeOf(
  tx: Transaction,
  { id, type }: Pick<EntityRow, "id" | "type">,
): Promise<EntityRow | undefined> {
  const data = (await readData(tx, type, [id])).get(id);
  const [row] = await tx.select().from(entity).where(eq(entity.id, id));
  const wholes = data ? linksOf({ type, data }).filter(({ kind }) => kind === "part") : [];
  const ids = wholes.map((whole) => whole.id);
  if (row?.audience && row.audience !== id) ids.push(row.audience);
  if (!ids.length) return undefined;
  const [found] = await tx
    .select()
    .from(entity)
    .where(and(inArray(entity.id, ids), sql`${entity.deletedAt} is not null`))
    .limit(1);
  return found;
}

/**
 * Removes an entity with everything it said: fields, text, history, comments, and what was deleted
 * together with it. Only the ids stay, for devices that still have a copy.
 */
export async function eraseTree(tx: Transaction, { id, deletedWith }: EntityRow) {
  const root = deletedWith ?? id;
  const tree = await collect(
    tx,
    id,
    ({ kind, deleted_with }) => kind === "part" || (kind === "member" && deleted_with === root),
  );
  const ids = [...tree];
  // The database empties the links of others. Their devices have to hear about that.
  const linked = (await referrersOf(tx, ids)).filter((referrer) => !tree.has(referrer.id));
  if (linked.length) {
    await tx
      .update(entity)
      .set({ seq: nextSeq })
      .where(
        inArray(
          entity.id,
          linked.map((referrer) => referrer.id),
        ),
      );
  }
  const files = await tx.select({ hash: file.hash }).from(file).where(inArray(file.id, ids));

  await tx.insert(erased).values(ids.map((each) => ({ id: each, seq: nextSeq })));
  // Parts come later in the list than what they belong to, so they have to go first.
  for (const type of entityTypes.toReversed()) {
    await tx.delete(tableOf(type)).where(inArray(tableOf(type).id, ids));
  }
  await tx.delete(entity).where(inArray(entity.id, ids));
  for (const { hash } of files) await releaseContent(tx, hash);
}

/**
 * Marks content for removal if no file has it any more. S3 may take its time, so `FilesService` does
 * the rest later.
 */
export async function releaseContent(tx: Transaction, hash: string) {
  await tx
    .update(blob)
    .set({ state: "deleting", text: "" })
    .where(and(eq(blob.hash, hash), notExists(tx.select().from(file).where(eq(file.hash, hash)))));
}

/**
 * Checks what an entity is about to point to. A link to something that was erased meanwhile is simply
 * left out: whoever made it could not know. What they cannot see does not exist for them.
 */
export async function checkLinks<T extends EntityData>(
  tx: Transaction,
  author: Actor,
  type: EntityType,
  data: T,
): Promise<T> {
  const links = linksOf({ type, data });
  if (!links.length) return data;
  const ids = links.map(({ id }) => id);
  const known = await tx
    .select({ id: entity.id, type: entity.type, audience: entity.audience })
    .from(entity)
    .where(and(inArray(entity.id, ids), isVisibleTo(author)));
  const typeById = new Map(known.map((row) => [row.id, row.type]));
  const gone = new Set(
    known.length < new Set(ids).size
      ? (await tx.select().from(erased).where(inArray(erased.id, ids))).map(({ id }) => id)
      : [],
  );
  const checked = { ...data };
  for (const { field, id, to, kind } of links) {
    const found = typeById.get(id);
    if (found) {
      if (!to.includes(found)) throw new Rejection(`${field} cannot be a ${found}`);
    } else if (!gone.has(id)) throw new Rejection("A linked record does not exist");
    else if (kind === "part") throw new Rejection("What this belongs to was deleted for good");
    else Object.assign(checked, { [field]: null });
  }
  if (new Set(known.map(({ audience }) => audience)).size > 1) {
    throw new Rejection("These belong to different conversations");
  }
  return checked;
}
