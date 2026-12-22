import { callsAgent, type EntityData } from "@unite/contracts";
import { and, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import { actor, agentConnection, agentRequest } from "../database/schema.js";

const agent = alias(actor, "agent");

/**
 * Remembers that a comment calls its author's agent, in the same transaction as the comment. Agents
 * cannot call: two of them could otherwise keep each other busy for ever.
 */
export async function noteRequest(
  tx: Transaction,
  authorId: string,
  commentId: string,
  data: EntityData,
) {
  if (!("body" in data) || !callsAgent(data.body)) return;
  const [found] = await tx
    .select({ agentId: agent.id })
    .from(agentConnection)
    .innerJoin(agent, and(eq(agent.id, agentConnection.agentId), isNull(agent.disabledAt)))
    .innerJoin(actor, and(eq(actor.id, agent.ownerId), eq(actor.kind, "human")))
    .where(eq(actor.id, authorId));
  if (found)
    await tx
      .insert(agentRequest)
      .values({ commentId, ...found })
      .onConflictDoNothing();
}
