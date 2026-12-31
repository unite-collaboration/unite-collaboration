import {
  type Actor,
  canStartItself,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  isFor,
  MAX_CHAIN,
  statusOf,
} from "@unite/contracts";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { findAgentOf } from "../agents/note-request.js";
import type { Transaction } from "../database/database.js";
import {
  actor,
  agentRequest,
  automation,
  automationCue,
  automationStart,
  automationState,
  comment,
  entity,
  notification,
  run,
} from "../database/schema.js";
import type { EntityRow } from "./entity-tables.js";
import { nextSeq } from "./feed.js";
import { Rejection } from "./rejection.js";
import { personBehind } from "./visibility.js";

/*
 * Who may do what with automations. An automation works with the Claude of a person, and with all that they can see. So
 * nobody but they can say what it does, and nothing but a person can set it off.
 */

type Automation = EntityDataByType["automation"];
type Run = EntityDataByType["run"];

export const OPEN = ["waiting", "called", "working"] as const;

/** Whoever does not work here any more cannot change theirs, and none of them runs. Then others can tidy up. */
async function checkOwner(tx: Transaction, author: Actor, { createdBy }: EntityRow, what: string) {
  const ownerId = await personBehind(tx, createdBy);
  if (ownerId === (author.ownerId ?? author.id)) return;
  const [owner] = await tx.select().from(actor).where(eq(actor.id, ownerId));
  if (owner && !owner.disabledAt) throw new Rejection(what);
}

/**
 * Before anything about an automation or a run changes, also its text, or whether it is there. `after` is what the fields
 * will say.
 */
export async function checkAutomation(
  tx: Transaction,
  author: Actor,
  current: EntityRow,
  before: EntityData,
  after?: EntityData,
  isRemoval = false,
) {
  if (current.type === "run") {
    if (author.kind !== "human") throw new Rejection("Only people can start or delete a run");
    return checkOwner(tx, author, current, "Only whoever started this can delete it");
  }
  if (current.type !== "automation") return;
  await checkOwner(tx, author, current, "Only whoever made this automation can change it");
  if (isRemoval || author.kind === "human") return;
  // Somebody could have talked the agent into it, and it would do that again and again.
  if ((before as Automation).startsItself || (after as Automation | undefined)?.startsItself) {
    throw new Rejection("Only people can change what starts by itself, or let it do so");
  }
}

/**
 * The files of an automation are a part of what it says, whoever has made them. So this comes before one is added to it,
 * taken away, or changed while it is there.
 */
export async function checkFile(
  tx: Transaction,
  author: Actor,
  ...states: (EntityData | undefined)[]
) {
  const targets = states.flatMap((data) => (data as EntityDataByType["file"])?.targetId ?? []);
  if (!targets.length) return;
  const found = await tx
    .select({ entity, automation })
    .from(entity)
    .innerJoin(automation, eq(automation.id, entity.id))
    .where(inArray(entity.id, targets));
  for (const { entity, automation } of found) {
    await checkAutomation(tx, author, entity, automation, automation);
  }
}

/** For a new one of the two. */
export async function checkNewAutomation(
  tx: Transaction,
  author: Actor,
  type: string,
  data: EntityData,
  isNews: boolean,
  createdById?: string,
) {
  if (type === "automation") {
    // It would work with the Claude of whoever it says.
    if (createdById && (await personBehind(tx, createdById)) !== (author.ownerId ?? author.id)) {
      throw new Rejection("Nobody can make an automation for somebody else");
    }
    if (author.kind !== "human" && (data as Automation).startsItself) {
      throw new Rejection("Only people can change what starts by itself, or let it do so");
    }
  }
  if (type !== "run") return;
  if (author.kind !== "human") throw new Rejection("Only people can start or delete a run");
  if (!isNews) throw new Rejection("A run cannot come from elsewhere");
  const { automationId, aboutId, byItself } = data as Run;
  const [open] = await tx
    .select({ id: run.id })
    .from(run)
    .innerJoin(entity, eq(entity.id, run.id))
    .innerJoin(agentRequest, eq(agentRequest.entityId, run.id))
    .where(
      and(
        eq(run.automationId, automationId),
        aboutId ? eq(run.aboutId, aboutId) : isNull(run.aboutId),
        eq(entity.createdBy, author.id),
        isNull(entity.deletedAt),
        or(
          inArray(agentRequest.state, [...OPEN]),
          // Whoever has not answered yet does not need the same question every morning.
          byItself ? eq(agentRequest.needsYou, true) : undefined,
        ),
      ),
    )
    .limit(1);
  if (open) throw new Rejection("Your agent is already working on this");
}

/** Gives a new run to the agent of whoever started it, in the same transaction. */
export async function noteRun(tx: Transaction, authorId: string, runId: string) {
  const agentId = await findAgentOf(tx, authorId);
  if (!agentId) throw new Rejection("Connect your agent first");
  await tx
    .insert(agentRequest)
    .values({ entityId: runId, agentId, requestedBy: authorId })
    .onConflictDoNothing();
}

type Task = EntityDataByType["task"];

/** The run that waits for this task, or that has gone on because of it. */
async function askedWith(tx: Transaction, taskId: string) {
  const [found] = await tx
    .select({ request: agentRequest, personId: entity.createdBy })
    .from(agentRequest)
    .innerJoin(entity, eq(entity.id, agentRequest.entityId))
    .where(and(eq(agentRequest.taskId, taskId), isNull(entity.deletedAt)));
  return found;
}

/**
 * Finishing the task lets Claude go on, with what its person may do. So nobody else can do that: not somebody who would use
 * their Claude, and not Claude, which would answer itself.
 */
export async function checkQuestion(
  tx: Transaction,
  author: Actor,
  taskId: string,
  data: Task,
  before: Task,
) {
  if (data.status !== "done" || before.status === "done") return;
  const asked = await askedWith(tx, taskId);
  if (!asked) return;
  // Such as while it is still writing the task. What is finished now would be lost.
  if (asked.request.state === "working") {
    throw new Rejection(
      "Your agent is still working on this. Try again as soon as it has answered",
    );
  }
  if (!asked.request.needsYou) return;
  if (author.id !== asked.personId) {
    throw new Rejection("Only whoever the agent has asked can finish this: it goes on afterwards");
  }
  if (!(await findAgentOf(tx, author.id))) throw new Rejection("Connect your agent first");
}

/**
 * Claude does what the task says once it is done, and its person has agreed to exactly that. So nobody else can write into it,
 * nor into what they have said about it.
 */
export async function checkWords(tx: Transaction, author: Actor, taskId: string) {
  const asked = await askedWith(tx, taskId);
  if (asked && asked.personId !== (author.ownerId ?? author.id)) {
    throw new Rejection(
      "Only whoever the agent has asked can change this: it does what is written here",
    );
  }
}

/** What this person has said about it is a part of that, also in the thread of somebody else: a "not this one" must not go. */
export async function checkSaid(
  tx: Transaction,
  author: Actor,
  id: string,
  { targetId }: EntityDataByType["comment"],
) {
  const asked = await askedWith(tx, targetId);
  if (!asked || asked.personId === (author.ownerId ?? author.id)) return;
  const [said] = await tx
    .select({ id: comment.id })
    .from(comment)
    .innerJoin(entity, eq(entity.id, comment.id))
    .where(
      and(or(eq(comment.id, id), eq(comment.parentId, id)), eq(entity.createdBy, asked.personId)),
    )
    .limit(1);
  if (said) await checkWords(tx, author, targetId);
}

/** The task of a question was finished, opened again, or is gone or back. */
export async function followQuestion(
  tx: Transaction,
  taskId: string,
  isDone: boolean,
  isThere = true,
) {
  const asked = await askedWith(tx, taskId);
  if (!asked) return;
  const { entityId, state, needsYou } = asked.request;
  const change = (values: Partial<typeof agentRequest.$inferInsert>) =>
    tx.update(agentRequest).set(values).where(eq(agentRequest.entityId, entityId));
  if (!isThere) {
    // Whoever throws the question away wants nothing of it.
    if (!needsYou) return;
    await change({ needsYou: false });
  } else if (isDone) {
    if (!needsYou) return;
    const agentId = await findAgentOf(tx, asked.personId);
    if (!agentId) throw new Rejection("Connect your agent first");
    await change({
      agentId,
      state: "waiting",
      attempts: 0,
      problem: null,
      needsYou: false,
      dueAt: new Date(),
    });
  } else {
    // Ticked off by mistake, or back from the trash. What Claude has begun is not taken back by that.
    if (needsYou || (state !== "waiting" && state !== "called" && state !== "done")) return;
    await change({ state: "done", problem: null, needsYou: true });
  }
  await tx.update(entity).set({ seq: nextSeq }).where(eq(entity.id, entityId));
  if (isDone || !isThere) await settleNews(tx, asked.personId, taskId);
}

/** Whoever has finished the task does not have to tick it off in the inbox as well. */
async function settleNews(tx: Transaction, personId: string, taskId: string) {
  const settled = await tx
    .update(notification)
    .set({ done: true })
    .where(
      and(
        eq(notification.recipientId, personId),
        eq(notification.aboutId, taskId),
        eq(notification.reason, "assigned"),
        eq(notification.done, false),
      ),
    )
    .returning({ id: notification.id });
  if (!settled.length) return;
  const ids = settled.map(({ id }) => id);
  await tx.update(entity).set({ seq: nextSeq }).where(inArray(entity.id, ids));
}

/** Whoever deletes a run before Claude has begun takes it back. */
export const takeBackRun = (tx: Transaction, runId: string) =>
  tx
    .delete(agentRequest)
    .where(
      and(eq(agentRequest.entityId, runId), inArray(agentRequest.state, ["waiting", "called"])),
    );

const when = (data: Automation) =>
  JSON.stringify([
    data.occasion,
    data.recordType,
    data.reaches,
    data.weekdays,
    data.monthDay,
    data.time,
    data.meetingType,
  ]);

/** From when on it starts by itself. What was before is over, also when it comes back from the trash. */
export async function noteActivation(
  tx: Transaction,
  id: string,
  data: EntityData,
  before?: EntityData,
) {
  const now = data as Automation;
  const then = before as Automation | undefined;
  if (!now.startsItself || !canStartItself(now.occasion)) return;
  if (then?.startsItself && when(then) === when(now)) return;
  await tx
    .insert(automationState)
    .values({ automationId: id, activeSince: sql`now()` })
    .onConflictDoUpdate({
      target: automationState.automationId,
      set: { activeSince: sql`now()` },
    });
}

/** What Claude does right after its answer still belongs to that run. */
const AFTERWARDS_MINUTES = 10;
/** How long a session may go on that nobody can end from here: as long as an agent may be silent. */
export const STOPPING_MINUTES = 30;

/** With such a task, the automation goes on that has asked. It is about one right away, and connected a moment later. */
async function isQuestion(tx: Transaction, id: string, { aboutId }: Task) {
  if (await askedWith(tx, id)) return true;
  if (!aboutId) return false;
  const [about] = await tx.select({ type: entity.type }).from(entity).where(eq(entity.id, aboutId));
  return about?.type === "automation";
}

/**
 * The automation an agent is working on, or has just worked on, with those that led to it. There is only one at a time, but
 * the session of one that was stopped may still go on beside it.
 */
async function causesOf(tx: Transaction, agentId: string) {
  const endedWithin = (minutes: number) =>
    gt(agentRequest.dueAt, sql`now() - make_interval(mins => ${minutes})`);
  const found = await tx
    .select({
      state: agentRequest.state,
      automationId: run.automationId,
      causes: automationStart.causes,
    })
    .from(agentRequest)
    .innerJoin(run, eq(run.id, agentRequest.entityId))
    .leftJoin(automationStart, eq(automationStart.id, run.id))
    .where(
      and(
        eq(agentRequest.agentId, agentId),
        or(
          eq(agentRequest.state, "working"),
          and(eq(agentRequest.state, "cancelled"), endedWithin(STOPPING_MINUTES)),
          and(inArray(agentRequest.state, ["done", "failed"]), endedWithin(AFTERWARDS_MINUTES)),
        ),
      ),
    )
    .orderBy(desc(sql`${agentRequest.state} = 'working'`), desc(agentRequest.dueAt));
  const last = found.find(({ state }) => state !== "cancelled");
  const stopped = found.filter(({ state }) => state === "cancelled");
  return [
    ...new Set(
      [...(last ? [last] : []), ...stopped].flatMap(({ automationId, causes }) => [
        automationId,
        ...(causes ?? []),
      ]),
    ),
  ];
}

/**
 * Somebody has made a record, or moved it on. That sets something off only for them: nobody uses the Claude of somebody else
 * that way. What their own Claude does counts as well, but never for an automation that has led to it.
 */
export async function noteCues(
  tx: Transaction,
  actorId: string,
  id: string,
  type: EntityType,
  data: EntityData,
  before?: EntityData,
) {
  const status = statusOf(type, data);
  const isMoved = status !== undefined && status !== (before && statusOf(type, before));
  if (before && !isMoved) return;
  // A file that belongs to something is where it should be.
  if (type === "file" && (data as EntityDataByType["file"]).targetId) return;
  const occasions = [
    ...(before ? [] : ["on_create" as const]),
    ...(isMoved ? ["on_status" as const] : []),
  ];
  // First of all, because this happens with every change, and mostly there is none.
  const active = await activeAutomations(tx, occasions, type);
  if (!active.length) return;
  const personId = await personBehind(tx, actorId);
  const isClaude = personId !== actorId;
  const fitting = active.filter(
    ({ ownerId, automation }) =>
      ownerId === personId &&
      isFor(automation, { type, data }) &&
      (automation.occasion === "on_create" || automation.reaches === status),
  );
  if (!fitting.length || (type === "task" && (await isQuestion(tx, id, data as Task)))) return;
  const causes = isClaude ? await causesOf(tx, actorId) : [];
  if (causes.length >= MAX_CHAIN) return;
  const due = fitting.filter((each) => !causes.includes(each.entity.id));
  if (!due.length) return;
  await tx
    .insert(automationCue)
    .values(due.map((each) => ({ automationId: each.entity.id, aboutId: id, causes })))
    .onConflictDoNothing();
}

/** Of those that may start by themselves right now. */
export const activeAutomations = (
  tx: Transaction,
  occasions: Automation["occasion"][],
  recordType?: EntityType,
) =>
  tx
    .select({
      automation,
      entity,
      activeSince: automationState.activeSince,
      /** Whose Claude it is. */
      ownerId: sql<string>`coalesce(${actor.ownerId}, ${actor.id})`,
    })
    .from(automation)
    .innerJoin(entity, eq(entity.id, automation.id))
    .innerJoin(automationState, eq(automationState.automationId, automation.id))
    .innerJoin(actor, eq(actor.id, entity.createdBy))
    .where(
      and(
        eq(automation.startsItself, true),
        inArray(automation.occasion, occasions),
        recordType && sql`${automation.recordType} = ${recordType}`,
        isNull(entity.deletedAt),
        sql`exists (select from "actor" "owner" where "owner"."id" = coalesce(${actor.ownerId}, ${actor.id}) and "owner"."disabled_at" is null)`,
      ),
    );
