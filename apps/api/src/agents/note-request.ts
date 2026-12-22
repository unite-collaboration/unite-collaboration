import { callsAgent, type EntityData, type EntityDataByType } from "@unite/contracts";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import { actor, agentConnection, agentRequest } from "../database/schema.js";

const agent = alias(actor, "agent");
type Task = EntityDataByType["task"];

/** Remembers that a comment calls its author's agent, in the same transaction as the comment. */
export async function noteMention(
  tx: Transaction,
  authorId: string,
  commentId: string,
  data: EntityData,
) {
  if (!("body" in data) || !callsAgent(data.body)) return;
  const agentId = await findConnected(tx, authorId, eq(agent.ownerId, authorId));
  // Editing the comment is not another call.
  if (agentId) await request(tx, authorId, commentId, agentId);
}

/**
 * The same for a task that somebody assigns to an agent, their own or that of somebody else. Whoever
 * takes it away again, or finishes it before the agent has begun, takes back the request.
 */
export async function noteAssignment(
  tx: Transaction,
  authorId: string,
  taskId: string,
  data: EntityData,
  before?: EntityData,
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
  if (!isAssigned || !assigneeId || isDone) return;
  const agentId = await findConnected(tx, authorId, eq(agent.id, assigneeId));
  if (agentId) await request(tx, authorId, taskId, agentId);
}

/** Only people can call agents: two agents could otherwise keep each other busy for ever. */
async function findConnected(tx: Transaction, authorId: string, which: SQL) {
  const [found] = await tx
    .select({ agentId: agent.id })
    .from(agentConnection)
    .innerJoin(agent, and(eq(agent.id, agentConnection.agentId), isNull(agent.disabledAt)))
    .innerJoin(actor, and(eq(actor.id, agent.ownerId), isNull(actor.disabledAt)))
    .where(
      and(
        which,
        sql`exists (select from "actor" "author" where "author"."id" = ${authorId} and "author"."kind" = 'human')`,
      ),
    );
  return found?.agentId;
}

const request = (tx: Transaction, requestedBy: string, entityId: string, agentId: string) =>
  tx.insert(agentRequest).values({ entityId, agentId, requestedBy }).onConflictDoNothing();
