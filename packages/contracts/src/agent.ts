import { z } from "zod";

/** What a person enters in their profile so that `@claude` wakes their own Claude. */
export const connectAgentSchema = z.strictObject({
  webhookUrl: z.url({ protocol: /^https?$/ }).max(2_000),
  /** Left out to keep the one that is already stored. */
  webhookToken: z.string().trim().min(1).max(2_000).optional(),
});
export type ConnectAgent = z.infer<typeof connectAgentSchema>;

export interface AgentConnection {
  agentId: string;
  /** Null as long as the agent only comes by itself, through MCP, and nothing can wake it. */
  webhookUrl: string | null;
  lastCalledAt: string | null;
  /** Why the last call did not work. */
  problem: string | null;
}

/** The access token appears only in the answer to the request that created it. */
export interface AgentConnectionCreated extends AgentConnection {
  token?: string;
}
