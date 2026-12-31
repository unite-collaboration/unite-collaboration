import {
  type Actor,
  callsAgent,
  canAssignTo,
  type EntityData,
  type EntityDataByType,
} from "@unite/contracts";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import { actor, agentConnection, agentRequest } from "../database/schema.js";
import { Rejection } from "../sync/rejection.js";

const agent = alias(actor, "agent");
type Task = EntityDataByType["task"];

/** Remembers that a comment or a message calls its author's agent, in the same transaction. */
export async function noteMention(
  tx: Transaction,
  authorId: string,
  entityId: string,
  data: EntityData,
) {
  if (!("mentions" in data) || !data.body.includes("@")) return;
  const found = await findConnected(tx, authorId, eq(agent.ownerId, authorId));
  // Editing it is not another call.
  if (found && callsAgent(data.body, found.name, data.mentions)) {
    await request(tx, authorId, entityId, found.agentId);
  }
}

const assigneeOf = (data?: EntityData) => (data as Task | undefined)?.assigneeId ?? null;

/** Whether a change gives a task to the agent of somebody else. One that has it already may keep it. */
async function goesToOthersAgent(
  tx: Transaction,
  author: Actor,
  data: EntityData,
  before?: EntityData,
) {
  const assigneeId = assigneeOf(data);
  if (!assigneeId || assigneeId === assigneeOf(before)) return false;
  const [assignee] = await tx.select().from(actor).where(eq(actor.id, assigneeId));
  return assignee !== undefined && !canAssignTo(assignee, author);
}

export async function checkAssignee(
  tx: Transaction,
  author: Actor,
  data: EntityData,
  before?: EntityData,
) {
  if (await goesToOthersAgent(tx, author, data, before)) {
    throw new Rejection(
      "This agent works for somebody else. Assign the task to that person instead",
    );
  }
}

/** An old version may have been with the agent of somebody else. Then the task stays with whom it is. */
export async function keepAssignee<T extends EntityData>(
  tx: Transaction,
  author: Actor,
  old: T,
  before: EntityData,
): Promise<T> {
  const isTheirs = await goesToOthersAgent(tx, author, old, before);
  return isTheirs ? { ...old, assigneeId: assigneeOf(before) } : old;
}

/**
 * The same for a task that somebody assigns to their agent. Whoever
 * takes it away again, or finishes it before the agent has begun, takes back the request.
 */
export async function noteAssignment(
  tx: Transaction,
  authorId: string,
  taskId: string,
  data: EntityData,
  before?: EntityData,
  isQuiet = false,
) {
  const { assigneeId, status } = data as Task;
  const isAssigned = assigneeId !== ((before as Task | undefined)?.assigneeId ?? null);
  const isDone = status === "done";
  if (before && (isAssigned || isDone)) {
    const notBegun = inArray(agentRequest.state, ["waiting", "called"]);
    await tx
      .delete(agentRequest)
      .where(and(eq(agentRequest.entityId, taskId), isAssigned ? undefined : notBegun));
  }
  if (isQuiet || !isAssigned || !assigneeId || isDone) return;
  const found = await findConnected(tx, authorId, eq(agent.id, assigneeId));
  if (found) await request(tx, authorId, taskId, found.agentId);
}

/** The agent of a person, if it can be called. */
export const findAgentOf = async (tx: Transaction, personId: string) =>
  (await findConnected(tx, personId, eq(agent.ownerId, personId)))?.agentId;

/** Only people can call agents: two agents could otherwise keep each other busy for ever. */
async function findConnected(tx: Transaction, authorId: string, which: SQL) {
  const [found] = await tx
    .select({ agentId: agent.id, name: agent.name })
    .from(agentConnection)
    .innerJoin(agent, and(eq(agent.id, agentConnection.agentId), isNull(agent.disabledAt)))
    .innerJoin(actor, and(eq(actor.id, agent.ownerId), isNull(actor.disabledAt)))
    .where(
      and(
        which,
        sql`exists (select from "actor" "author" where "author"."id" = ${authorId} and "author"."kind" = 'human')`,
      ),
    );
  return found;
}

const request = (tx: Transaction, requestedBy: string, entityId: string, agentId: string) =>
  tx.insert(agentRequest).values({ entityId, agentId, requestedBy }).onConflictDoNothing();
