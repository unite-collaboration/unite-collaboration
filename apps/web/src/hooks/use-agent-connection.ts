import type { AgentConnection } from "@unite/contracts";
import { useEffect, useState } from "react";
import { agentApi } from "@/lib/agent";
import { t, translate } from "@/lib/i18n";
import { useAction } from "./use-action";

/** How the Claude of this person is connected, and everything that can be done about it. */
export function useAgentConnection() {
  /** Undefined while that is not known yet. */
  const [connection, setConnection] = useState<AgentConnection | null>();
  /** Shown only once: the server does not keep it. */
  const [token, setToken] = useState<string>();
  const { run, busy, message } = useAction();

  useEffect(() => {
    void run(async () => setConnection((await agentApi.get()).connection));
  }, [run]);

  return {
    connection,
    token,
    busy,
    message,
    save: (webhookUrl: string, webhookToken: string) =>
      run(async () => {
        const saved = await agentApi.connect({ webhookUrl, ...(webhookToken && { webhookToken }) });
        setConnection(saved);
        if (saved.token) setToken(saved.token);
        return t("Saved.");
      }),
    test: () =>
      run(async () => {
        const { problem } = await agentApi.test();
        if (problem) throw new Error(translate(problem));
        return t("Claude was started. In a minute or two it should appear at the top.");
      }),
    renewToken: () =>
      run(async () => {
        setToken((await agentApi.renewToken()).token);
        return t("The old access token no longer works.");
      }),
    disconnect: () =>
      run(async () => {
        await agentApi.disconnect();
        setConnection(null);
        setToken(undefined);
        return t("Disconnected. Your Claude has no access any more.");
      }),
  };
}
