import type { AgentConnection, AgentConnectionCreated, ConnectAgent } from "@unite/contracts";
import { rememberedActor } from "./session";
import { useSync } from "./use-sync";

/** The Claude of whoever is signed in, if one is connected. */
export function useOwnAgent() {
  const { actors } = useSync();
  const own = rememberedActor()?.id;
  return actors.find(({ ownerId, disabled }) => ownerId === own && !disabled);
}

async function request<T>(method: string, path = "", body?: object): Promise<T> {
  const response = await fetch(`/api/agent${path}`, {
    method,
    ...(body && {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => {
    throw new Error("The server cannot be reached right now.");
  });
  if (response.status === 204) return undefined as T;
  const answer = (await response.json().catch(() => ({}))) as { message?: string };
  if (!response.ok) throw new Error(answer.message ?? "That did not work.");
  return answer as T;
}

export const agentApi = {
  get: () => request<{ connection: AgentConnection | null }>("GET"),
  connect: (input: ConnectAgent) => request<AgentConnectionCreated>("PUT", "", input),
  renewToken: () => request<{ token: string }>("POST", "/token"),
  test: () => request<{ result: string; problem?: string }>("POST", "/test"),
  disconnect: () => request<void>("DELETE"),
  retry: (commentId: string) => request<void>("POST", `/requests/${commentId}/retry`),
};
