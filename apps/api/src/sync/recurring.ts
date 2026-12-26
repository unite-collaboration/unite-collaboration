import { randomUUID } from "node:crypto";
import {
  addDays,
  type EntityDataByType,
  missingFor,
  nextDueOn,
  positionBetween,
} from "@unite/contracts";
import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { entity, entityVersion, reference, task } from "../database/schema.js";
import { mentionsInDoc } from "../documents/body.js";
import { type Block, replaceBlocks, toBlocks } from "../documents/body-editor.js";
import { appendUpdate, currentBody, noteAuthor } from "./bodies.js";
import { eraseTree, referrersOf } from "./deletion.js";
import { type EntityRow, readData } from "./entity-tables.js";
import { insertEntity } from "./insert.js";
import { dayOf } from "./invoices.js";
import { followMentions } from "./mentions.js";

/*
 * A task that comes again. There is never more than one that is open: the next one is made when the last one is
 * done. It tells nobody and calls no agent, since nobody has asked for it just now.
 */

type Task = EntityDataByType["task"];

/** To be called after the status of a task may have changed. */
export async function followRhythm(
  tx: Transaction,
  actorId: string,
  current: EntityRow,
  data: Task,
  before: Task,
) {
  if (data.status === before.status || data.parentId) return;
  if (before.status === "done") return takeBack(tx, current.id);
  if (data.status !== "done" || !data.rhythm) return;
  const [known] = await followersOf(tx, current.id);
  if (known) return;

  const dueOn = nextDueOn(data.dueOn, data.rhythm, dayOf(new Date()));
  const [behind] = await tx
    .select({ position: sql<string | null>`min(${task.position})` })
    .from(task)
    .where(gt(task.position, data.position));
  const id = await copy(tx, actorId, current, {
    ...data,
    ...againOf(before),
    dueOn,
    previousId: current.id,
    position: positionBetween(data.position, behind?.position ?? null),
  });

  const steps = await tx
    .select({ entity })
    .from(task)
    .innerJoin(entity, eq(entity.id, task.id))
    .where(and(eq(task.parentId, current.id), isNull(entity.deletedAt)))
    .orderBy(asc(task.position));
  const tasks = await readData(
    tx,
    "task",
    steps.map((step) => step.entity.id),
  );
  for (const step of steps) {
    const own = tasks.get(step.entity.id) as Task;
    await copy(tx, actorId, step.entity, {
      ...own,
      ...againOf(own),
      // As long before the whole as last time.
      dueOn: own.dueOn && data.dueOn && addDays(own.dueOn, daysBetween(data.dueOn, dueOn)),
      parentId: id,
      // Tells it apart from one that somebody adds by hand.
      previousId: step.entity.id,
    });
  }
}

/** Where it starts again. What was waited for is over. */
function againOf(task: Task) {
  const isStarted = task.status === "done" || task.status === "waiting";
  const open = {
    status: isStarted ? ("next" as const) : task.status,
    waitingFor: "",
    closedAt: null,
  };
  return missingFor("task", { ...task, ...open }) ? { ...open, status: "inbox" as const } : open;
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

async function copy(tx: Transaction, actorId: string, from: EntityRow, data: Task) {
  const id = randomUUID();
  // Whoever gave it to somebody has given them this one as well.
  const origin = { createdById: from.createdBy };
  await insertEntity(tx, actorId, "task", id, data, from.audience, undefined, origin);
  const blocks = toBlocks(await currentBody(tx, from.id)).map(unticked);
  const doc = await currentBody(tx, id);
  const update = replaceBlocks(doc, blocks);
  const [row] = await tx.select({ seq: entity.seq }).from(entity).where(eq(entity.id, id));
  if (!row) throw new Error(`Task ${id} was not written`);
  await noteAuthor(tx, id, actorId, update);
  await appendUpdate(tx, id, row.seq, update);
  const mentioned = { before: new Set<string>(), after: mentionsInDoc(doc) };
  await followMentions(tx, actorId, id, mentioned, false);
  return id;
}

/** A list in the text starts from the beginning as well. */
const unticked = (block: Block): Block => ({
  ...block,
  props: block.type === "checkListItem" ? { ...block.props, checked: false } : block.props,
  children: block.children.map(unticked),
});

const followersOf = (tx: Transaction, id: string) =>
  tx
    .select({ entity })
    .from(task)
    .innerJoin(entity, eq(entity.id, task.id))
    .where(and(eq(task.previousId, id), isNull(entity.deletedAt)));

/** It was not done after all. The next one goes again, unless somebody has already done something with it. */
async function takeBack(tx: Transaction, id: string) {
  for (const { entity: next } of await followersOf(tx, id)) {
    const steps = await tx.select().from(task).where(eq(task.parentId, next.id));
    const ids = [next.id, ...steps.map((step) => step.id)];
    if (steps.some((step) => !step.previousId) || (await isTouched(tx, ids))) continue;
    for (const each of await tx.select().from(entity).where(inArray(entity.id, ids))) {
      await eraseTree(tx, each);
    }
  }
}

/** Whether anything has happened to one of these since they were made: a change, a comment, a file. */
async function isTouched(tx: Transaction, ids: string[]) {
  const versions = await tx
    .select()
    .from(entityVersion)
    .where(inArray(entityVersion.entityId, ids));
  if (versions.some(({ version, startedAt, endedAt }) => version > 1 || endedAt > startedAt)) {
    return true;
  }
  const mentions = await tx
    .select({ id: reference.id })
    .from(reference)
    .where(and(inArray(reference.fromId, ids), eq(reference.kind, "mentioned")));
  const own = new Set([...ids, ...mentions.map(({ id }) => id)]);
  return (await referrersOf(tx, ids)).some(({ id }) => !own.has(id));
}
