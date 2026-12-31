import {
  type AgentConnection,
  type AgentVisitor,
  agentNames,
  type ConnectAgent,
} from "@unite/contracts";
import { useSync } from "@/hooks/use-sync";
import { request } from "./api";
import { rememberedActor } from "./session";

/** The agent of whoever is signed in, if one is connected. */
export function useOwnAgent() {
  const { actors } = useSync();
  const own = rememberedActor()?.id;
  return actors.find(({ ownerId, disabled }) => ownerId === own && !disabled);
}

/** What this person writes after an @ to call it. Without one, what most people would write. */
export const useAgentName = () => useOwnAgent()?.name ?? agentNames.claude;

/** How long it may take to come after it was called. Starting it takes a minute or two. */
const PATIENCE_MS = 10 * 60_000;

export type WakeState = "untested" | "waiting" | "works" | "silent" | "failed";

/** Whether unite can wake the agent. A call that went out is not enough: it has to have come. */
export function wakeStateOf(
  connection: AgentConnection | null | undefined,
  now = Date.now(),
): WakeState {
  if (!connection?.webhookUrl || !connection.lastCalledAt) return "untested";
  const { lastCalledAt, answeredAt, problem } = connection;
  if (problem) return "failed";
  if (answeredAt && answeredAt >= lastCalledAt) return "works";
  return now - Date.parse(lastCalledAt) < PATIENCE_MS ? "waiting" : "silent";
}

export const agentApi = {
  get: () => request<{ connection: AgentConnection | null }>("GET", "agent"),
  connect: (input: ConnectAgent) => request<AgentConnection>("PUT", "agent", input),
  rename: (name: string) => request("PUT", "agent/name", { name }),
  removeGrant: (id: string) => request("DELETE", `agent/grants/${id}`),
  removeToken: () => request("DELETE", "agent/token"),
  removeWebhook: () => request("DELETE", "agent/webhook"),
  test: () => request<{ result: string; problem?: string }>("POST", "agent/test"),
  disconnect: () => request("DELETE", "agent"),
  /** The agent sent the person here to ask whether it may come in. */
  whoAsks: (query: string) => request<AgentVisitor>("POST", "oauth/question", { query }),
  answer: (query: string, allow: boolean) =>
    request<{ url: string }>("POST", "oauth/answer", { query, allow }),
  cancel: (runId: string) => request("POST", `agent/requests/${runId}/cancel`),
  retry: (requestId: string) => request("POST", `agent/requests/${requestId}/retry`),
};
