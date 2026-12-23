import type { AgentConnection, AgentConnectionCreated, ConnectAgent } from "@unite/contracts";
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
  connect: (input: ConnectAgent) => request<AgentConnectionCreated>("PUT", "agent", input),
  renewToken: () => request<{ token: string }>("POST", "agent/token"),
  test: () => request<{ result: string; problem?: string }>("POST", "agent/test"),
  disconnect: () => request("DELETE", "agent"),
  retry: (requestId: string) => request("POST", `agent/requests/${requestId}/retry`),
};
