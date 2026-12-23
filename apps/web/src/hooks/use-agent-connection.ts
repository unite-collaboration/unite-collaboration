import type { AgentConnection } from "@unite/contracts";
import { useCallback, useEffect, useState } from "react";
import { agentApi, wakeStateOf } from "@/lib/agent";
import { useAction } from "./use-action";

const LOOK_AGAIN_MS = 4_000;

/** How the Claude of this person is connected, and everything that can be done about it. */
export function useAgentConnection() {
  /** Undefined while that is not known yet. */
  const [connection, setConnection] = useState<AgentConnection | null>();
  /** Somebody pressed the button, and wants to see this very call arrive. */
  const [isTesting, setTesting] = useState(false);
  const { run, busy, message } = useAction();
  const reload = useCallback(async () => setConnection((await agentApi.get()).connection), []);

  const state = wakeStateOf(connection);
  // Claude is also called while everything works. That is no reason to doubt it.
  const wake = state === "waiting" && connection?.answeredAt && !isTesting ? "works" : state;

  useEffect(() => {
    void run(reload);
  }, [run, reload]);

  useEffect(() => {
    // Somebody allowed Claude in another tab, or in the terminal, or it is on its way.
    const refresh = () => void reload().catch(() => {});
    addEventListener("focus", refresh);
    const timer = state === "waiting" ? setInterval(refresh, LOOK_AGAIN_MS) : undefined;
    return () => {
      removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [state, reload]);

  /** What came of it is in the connection, so there is nothing to say but what went wrong. */
  const change = (action: () => Promise<unknown>) =>
    run(async () => {
      await action();
      await reload();
    });

  return {
    connection,
    wake,
    busy,
    message,
    save: (webhookUrl: string, webhookToken: string) =>
      change(() => agentApi.connect({ webhookUrl, ...(webhookToken && { webhookToken }) })),
    test: () => {
      setTesting(true);
      return change(agentApi.test);
    },
    removeGrant: (id: string) => change(() => agentApi.removeGrant(id)),
    removeToken: () => change(agentApi.removeToken),
    removeWebhook: () => change(agentApi.removeWebhook),
    disconnect: () => change(agentApi.disconnect),
  };
}
