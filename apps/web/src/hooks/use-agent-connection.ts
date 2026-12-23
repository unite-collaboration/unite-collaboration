import type { AgentConnection } from "@unite/contracts";
import { useCallback, useEffect, useState } from "react";
import { agentApi } from "@/lib/agent";
import { t, translate } from "@/lib/i18n";
import { useAction } from "./use-action";

/** How the Claude of this person is connected, and everything that can be done about it. */
export function useAgentConnection() {
  /** Undefined while that is not known yet. */
  const [connection, setConnection] = useState<AgentConnection | null>();
  const { run, busy, message } = useAction();
  const reload = useCallback(async () => setConnection((await agentApi.get()).connection), []);

  useEffect(() => {
    void run(reload);
    // Somebody allowed Claude in another tab, or in the terminal.
    const refresh = () => void reload().catch(() => {});
    addEventListener("focus", refresh);
    return () => removeEventListener("focus", refresh);
  }, [run, reload]);

  const remove = (removal: Promise<unknown>) => removal.then(reload);

  return {
    connection,
    busy,
    message,
    save: (webhookUrl: string, webhookToken: string) =>
      run(async () => {
        setConnection(
          await agentApi.connect({ webhookUrl, ...(webhookToken && { webhookToken }) }),
        );
        return t("Saved.");
      }),
    test: () =>
      run(async () => {
        const { problem } = await agentApi.test();
        if (problem) throw new Error(translate(problem));
        return t("Claude was started. In a minute or two it should appear at the top.");
      }),
    removeGrant: (id: string) => run(() => remove(agentApi.removeGrant(id))),
    removeToken: () => run(() => remove(agentApi.removeToken())),
    removeWebhook: () => run(() => remove(agentApi.removeWebhook())),
    disconnect: () =>
      run(async () => {
        await agentApi.disconnect();
        setConnection(null);
        return t("Disconnected. Your Claude has no access any more.");
      }),
  };
}
