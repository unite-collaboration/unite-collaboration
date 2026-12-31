import {
  categoryKindOf,
  categorySources,
  defaultCategories,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  inheritedCategory,
  lastPosition,
  nextColor,
  SETTINGS_ID,
  settingsDefaults,
  withFieldsOfMain,
  withMentions,
} from "@unite/contracts";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "../database/database.js";
import {
  actor,
  category,
  comment,
  document,
  entity,
  lineItem,
  proposal,
  settings,
  task,
} from "../database/schema.js";
import { readData } from "./entity-tables.js";
import { lockFeed, nextSeq } from "./feed.js";
import { insertEntity } from "./insert.js";
import { completeInvoice } from "./invoices.js";
import { Rejection } from "./rejection.js";

/** Fills in what a new entity leaves open and only the server knows for sure. */
export async function complete<T extends EntityData>(
  tx: Transaction,
  type: EntityType,
  given: object,
  data: T,
): Promise<T> {
  const result = { ...data };
  if (type in categorySources && !("categoryId" in given))
    Object.assign(result, { categoryId: await categoryOfSource(tx, type, data) });
  if (type === "category") {
    const { kind } = data as EntityDataByType["category"];
    const others = await tx.select().from(category).where(eq(category.kind, kind));
    if (!("color" in given)) Object.assign(result, { color: nextColor(others) });
    if (!("position" in given))
      Object.assign(result, { position: lastPosition(others.map(({ position }) => position)) });
  }
  if (type === "task" && !("position" in given)) {
    const [last] = await tx
      .select({ position: sql<string | null>`max(${task.position})` })
      .from(task);
    Object.assign(result, { position: lastPosition(last?.position ? [last.position] : []) });
  }
  if (isNested(data) && !("position" in given)) {
    Object.assign(result, { position: await lastIn(tx, data.parentId) });
  }
  if (type === "line_item" && "maxQuantity" in data) {
    if (!("position" in given)) {
      const { proposalId, invoiceId } = data;
      const [last] = await tx
        .select({ position: sql<string | null>`max(${lineItem.position})` })
        .from(lineItem)
        .where(
          proposalId
            ? eq(lineItem.proposalId, proposalId)
            : eq(lineItem.invoiceId, invoiceId as string),
        );
      Object.assign(result, { position: lastPosition(last?.position ? [last.position] : []) });
    }
    if (!("taxRate" in given)) Object.assign(result, { taxRate: (await readSettings(tx)).taxRate });
  }
  if (type === "invoice")
    return completeInvoice(tx, given, result as EntityDataByType["invoice"]) as Promise<T>;
  if (type === "proposal") Object.assign(result, { number: await nextProposalNumber(tx) });
  return result;
}

/** What it comes from says what it is, see `inheritedCategory`. */
async function categoryOfSource(tx: Transaction, type: EntityType, data: EntityData) {
  const known = new Map<string, { type: EntityType; data: EntityData }>();
  let next = [{ type, data }];
  while (next.length) {
    const ids = next.flatMap(({ type, data }) =>
      (categorySources[type] ?? []).flatMap(
        (field) => (data as unknown as Record<string, string | null>)[field] ?? [],
      ),
    );
    const wanted = [...new Set(ids)].filter((id) => !known.has(id));
    const rows = wanted.length
      ? await tx.select().from(entity).where(inArray(entity.id, wanted))
      : [];
    next = [];
    for (const row of rows) {
      const data = (await readData(tx, row.type, [row.id])).get(row.id);
      if (!data) continue;
      known.set(row.id, { type: row.type, data });
      next.push({ type: row.type, data });
    }
  }
  return inheritedCategory(type, data, (id) => known.get(id));
}

/** Income and expenses have categories of their own. */
export async function checkCategory(tx: Transaction, type: EntityType, data: EntityData) {
  const kind = categoryKindOf(type);
  if (!kind || !("categoryId" in data) || !data.categoryId) return;
  const [found] = await tx.select().from(category).where(eq(category.id, data.categoryId));
  if (found && found.kind !== kind)
    throw new Rejection(`categoryId has to be a category of the kind ${kind}`);
}

type Nested = EntityDataByType["document"];
const isNested = (data: EntityData): data is Nested => "parentId" in data && "icon" in data;
type Task = EntityDataByType["task"];
const isTask = (data: EntityData): data is Task => "parentId" in data && "assigneeId" in data;

/** The place after everything else inside a document, or at the top level. */
async function lastIn(tx: Transaction, parentId: string | null) {
  const [last] = await tx
    .select({ position: sql<string | null>`max(${document.position})` })
    .from(document)
    .where(parentId ? eq(document.parentId, parentId) : isNull(document.parentId));
  return lastPosition(last?.position ? [last.position] : []);
}

/** Why something cannot be inside of what its `parentId` says, if it cannot. */
export async function whyNotInside(tx: Transaction, id: string, data: EntityData) {
  if (isTask(data)) return whyNoSubtask(tx, id, data);
  if (await isLoop(tx, id, data))
    return "A document cannot be inside itself, or inside one that it contains";
  return undefined;
}

/** There is one level of subtasks. What is put into a subtask goes to its main task, see `tidy`. */
async function whyNoSubtask(tx: Transaction, id: string, { parentId }: Task) {
  if (!parentId) return undefined;
  const [main] = await tx.select().from(task).where(eq(task.id, parentId));
  if (parentId === id || main?.parentId === id) return "A task cannot be a subtask of itself";
  const [inside] = await tx
    .select({ id: task.id })
    .from(task)
    .innerJoin(entity, eq(entity.id, task.id))
    .where(and(eq(task.parentId, id), isNull(entity.deletedAt)))
    .limit(1);
  return inside && "A task that has subtasks cannot be a subtask itself";
}

/** A subtask that is taken out of its main task stays in the same project, unless somebody chose another one. */
export async function keepProject<T extends EntityData>(
  tx: Transaction,
  data: T,
  before: EntityData,
  change: object,
): Promise<T> {
  if (!isTask(data) || !isTask(before) || !before.parentId || data.parentId) return data;
  if ("projectId" in change) return data;
  const [main] = await tx.select().from(task).where(eq(task.id, before.parentId));
  return { ...data, projectId: main?.projectId ?? null };
}

/** Whether a document would end up inside itself. */
async function isLoop(tx: Transaction, id: string, data: EntityData): Promise<boolean> {
  if (!isNested(data) || !data.parentId) return false;
  const { rows } = await tx.execute(sql`
    with recursive above as (
      select ${data.parentId}::uuid as id
      union select parent_id from ${document} join above using (id) where parent_id is not null
    ) select from above where id = ${id}`);
  return rows.length > 0;
}

/** What has to be true between fields, or between an entity and the one it belongs to. */
export async function tidy<T extends EntityData>(
  tx: Transaction,
  data: T,
  before?: EntityData,
): Promise<T> {
  let result = data;
  if (isNested(data) && before && isNested(before) && data.parentId !== before.parentId) {
    // Its place among others says nothing about its place in here.
    if (data.position === before.position)
      result = { ...result, position: await lastIn(tx, data.parentId) };
  }
  if ("targetId" in data && "parentId" in data && data.parentId) {
    const [parent] = await tx.select().from(comment).where(eq(comment.id, data.parentId));
    if (parent) {
      // An answer to an answer belongs to the same thread, and a thread is about one thing.
      const { parentId, targetId } = parent;
      result = { ...result, parentId: parentId ?? data.parentId, targetId };
    }
    if (data.resolvedAt) throw new Rejection("Only a whole thread can be settled, not an answer");
  }
  if (isTask(data) && data.parentId) {
    const [main] = await tx.select().from(task).where(eq(task.id, data.parentId));
    result = withFieldsOfMain({ ...result, parentId: main?.parentId ?? data.parentId });
  }
  if ("recurringId" in data && data.recurringId && !data.recurringOn) {
    throw new Rejection("recurringOn is missing: which date of the other one is this?");
  }
  if ("mentions" in data) {
    const known = before && "mentions" in before ? before.mentions : [];
    result = withMentions(result, await membersIn(tx), known);
  }
  return result;
}

const membersIn = async (tx: Transaction) =>
  (await tx.select().from(actor)).map(({ id, kind, name, ownerId, disabledAt }) => ({
    photo: null,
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

/** A new workspace starts with these, and with some categories. */
export async function ensureSettings(db: Database | Transaction, actorId: string) {
  await db.transaction(async (tx) => {
    await lockFeed(tx);
    const isNew = await insertEntity(tx, actorId, "settings", SETTINGS_ID, settingsDefaults);
    if (!isNew) return;
    for (const { id, ...data } of defaultCategories)
      await insertEntity(tx, actorId, "category", id, data);
  });
}
