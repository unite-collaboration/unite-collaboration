import type { AgentVisitor } from "@unite/contracts";
import { useEffect, useState } from "react";
import { agentApi } from "@/lib/agent";
import { NotSignedIn } from "@/lib/api";
import { useAction } from "./use-action";

/** The agent asks whether it may come in. `query` is what it sent along. */
export function useAgentConsent(query: string) {
  const [visitor, setVisitor] = useState<AgentVisitor>();
  /** The device remembers somebody whose session is over. */
  const [isSignedOut, setSignedOut] = useState(false);
  const [isAnswered, setAnswered] = useState(false);
  const { run, busy, message } = useAction();

  useEffect(() => {
    void run(async () => {
      try {
        setVisitor(await agentApi.whoAsks(query));
      } catch (error) {
        if (!(error instanceof NotSignedIn)) throw error;
        setSignedOut(true);
      }
    });
  }, [run, query]);

  return {
    visitor,
    isSignedOut,
    isAnswered,
    busy,
    message,
    /** Leads back to the agent. */
    answer: (allow: boolean) =>
      run(async () => {
        const { url } = await agentApi.answer(query, allow);
        setAnswered(true);
        location.assign(url);
      }),
  };
}
