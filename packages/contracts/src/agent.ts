import { z } from "zod";

/** What a person enters in their profile so that `@claude` wakes their own Claude. */
export const connectAgentSchema = z.strictObject({
  webhookUrl: z.url({ protocol: /^https?$/ }).max(2_000),
  /** Left out to keep the one that is already stored. */
  webhookToken: z.string().trim().min(1).max(2_000).optional(),
});
export type ConnectAgent = z.infer<typeof connectAgentSchema>;

/** One place from where the agent works in unite, such as Claude Code on one computer. */
export interface AgentGrant {
  id: string;
  name: string;
  createdAt: string;
  /** Null until it has done something. */
  lastUsedAt: string | null;
}

export interface AgentConnection {
  agentId: string;
  /** Everything its person allowed in. */
  grants: AgentGrant[];
  /** Whether it can also come in with an access token, from before people allowed it in the browser. */
  hasToken: boolean;
  /** Null as long as the agent only comes by itself, through MCP, and nothing can wake it. */
  webhookUrl: string | null;
  lastCalledAt: string | null;
  /** When the agent last came after a call. Only this shows that calling it works from end to end. */
  answeredAt: string | null;
  /** Why the last call did not work. */
  problem: string | null;
}

/** The page of the app that asks a person whether Claude may come in. */
export const agentConsentPage = "connect-agent";

/** What was after the question mark when Claude sent the person here. */
export const agentQuestionSchema = z.strictObject({ query: z.string().max(10_000) });
export type AgentQuestion = z.infer<typeof agentQuestionSchema>;

export const agentAnswerSchema = agentQuestionSchema.extend({ allow: z.boolean() });
export type AgentAnswer = z.infer<typeof agentAnswerSchema>;

/** Who wants to come in. */
export interface AgentVisitor {
  name: string;
  /** Where the access goes. Null if that is the computer in front of the person. */
  host: string | null;
}
