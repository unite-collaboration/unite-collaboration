import { z } from "zod";
import type { Mention } from "./entities.js";

/** Whose agent somebody can bring along. How each is woken is in `apps/api/src/agents/webhook.ts`. */
export const agentProviders = ["claude", "chatgpt", "gemini", "mistral"] as const;
export type AgentProvider = (typeof agentProviders)[number];

/** What it is called until its person gives it another name. */
export const agentNames: Record<AgentProvider, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  mistral: "Mistral",
};

/** One word, because it is written after an @. */
export const agentNameSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(30)
    .regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u),
});
export type AgentName = z.infer<typeof agentNameSchema>;

/** Whether a text calls the agent with this name. Somebody whose name only begins with it is somebody else. */
export function callsAgent(
  text: string,
  name: string = agentNames.claude,
  mentions: readonly Mention[] = [],
): boolean {
  const exact = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_@.])@${exact}(?![\\p{L}\\p{N}_])`, "giu");
  const others = mentions.filter((mention) => mention.name.length > name.length);
  return [...text.matchAll(pattern)].some(({ index }) => {
    const rest = text.slice(index + 1).toLowerCase();
    return !others.some((other) => rest.startsWith(other.name.toLowerCase()));
  });
}

/** What a person enters in their settings so that unite can wake their own agent. */
export const connectAgentSchema = z.strictObject({
  provider: z.enum(agentProviders).default("claude"),
  /** Only for those where every agent has an address of its own. */
  webhookUrl: z
    .url({ protocol: /^https?$/ })
    .max(2_000)
    .optional(),
  /** The token of the webhook, or the API key. Left out to keep the one that is already stored. */
  webhookToken: z.string().trim().min(1).max(2_000).optional(),
});
export type ConnectAgent = z.input<typeof connectAgentSchema>;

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
  /** What it is called with, after an @. */
  name: string;
  /** Who wakes it. */
  provider: AgentProvider;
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
