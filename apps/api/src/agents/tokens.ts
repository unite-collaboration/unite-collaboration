import { randomUUID } from "node:crypto";
import { type AgentProvider, agentNames } from "@unite/contracts";
import { and, eq, sql } from "drizzle-orm";
import { hashSecret, newSecret } from "../accounts/secrets.js";
import type { Database, Transaction } from "../database/database.js";
import { agentConnection, agentGrant, agentToken } from "../database/schema.js";

/** So that nobody takes one for the token of a session or of an agent that has only that. */
export const PREFIX = "uniteg_";
export const later = (time: string) => sql`now() + ${time}::interval`;

/** No program has this address: it only tells these apart from what a person has allowed. */
const clientOf = (provider: AgentProvider) => `call:${provider}`;

/**
 * Access for an agent that cannot ask its person: they have allowed it by connecting its API key. It is sent along with a
 * call, lasts for two hours and cannot be renewed. `webhookToken` is the key as it is stored, which this call is made with: if it has
 * been changed or removed meanwhile, there is no access. Whoever does that waits for the row, and ends the calls afterwards.
 */
export async function letInForCall(
  db: Database,
  agentId: string,
  provider: AgentProvider,
  webhookToken: string,
) {
  const token = newSecret(PREFIX);
  await db.transaction(async (tx) => {
    const [connection] = await tx
      .select({ webhookToken: agentConnection.webhookToken })
      .from(agentConnection)
      .where(eq(agentConnection.agentId, agentId))
      .for("update");
    if (connection?.webhookToken !== webhookToken) throw new Error("The connection has changed");
    const clientId = clientOf(provider);
    const isThis = and(eq(agentGrant.agentId, agentId), eq(agentGrant.clientId, clientId));
    const [known] = await tx.select().from(agentGrant).where(isThis);
    const id = known?.id ?? randomUUID();
    if (!known) {
      const clientName = agentNames[provider];
      await tx.insert(agentGrant).values({ id, agentId, clientId, clientName });
    }
    const hash = hashSecret(token);
    await tx
      .insert(agentToken)
      .values({ hash, grantId: id, kind: "access", expiresAt: later("2 hours") });
  });
  return token;
}

/** What was sent along with calls so far opens nothing any more. */
export const endCalls = (tx: Database | Transaction, agentId: string) =>
  tx
    .delete(agentGrant)
    .where(and(eq(agentGrant.agentId, agentId), sql`${agentGrant.clientId} like 'call:%'`));
