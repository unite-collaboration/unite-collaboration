import type { AgentConnection, AgentVisitor, ConnectAgent } from "@unite/contracts";
import { useSync } from "@/hooks/use-sync";
import { request } from "./api";
import { rememberedActor } from "./session";

/** The Claude of whoever is signed in, if one is connected. */
export function useOwnAgent() {
  const { actors } = useSync();
  const own = rememberedActor()?.id;
  return actors.find(({ ownerId, disabled }) => ownerId === own && !disabled);
}

export const agentApi = {
  get: () => request<{ connection: AgentConnection | null }>("GET", "agent"),
  connect: (input: ConnectAgent) => request<AgentConnection>("PUT", "agent", input),
  removeGrant: (id: string) => request("DELETE", `agent/grants/${id}`),
  removeToken: () => request("DELETE", "agent/token"),
  removeWebhook: () => request("DELETE", "agent/webhook"),
  test: () => request<{ result: string; problem?: string }>("POST", "agent/test"),
  disconnect: () => request("DELETE", "agent"),
  /** Claude sent the person here to ask whether it may come in. */
  whoAsks: (query: string) => request<AgentVisitor>("POST", "oauth/question", { query }),
  answer: (query: string, allow: boolean) =>
    request<{ url: string }>("POST", "oauth/answer", { query, allow }),
  retry: (requestId: string) => request("POST", `agent/requests/${requestId}/retry`),
};
