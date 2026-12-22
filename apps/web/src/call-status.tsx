import type { AgentRequest } from "@unite/contracts";
import { Button } from "@/components/ui/button";
import { agentApi } from "./agent";

const states: Record<AgentRequest["state"], string> = {
  waiting: "Claude is being called",
  called: "Claude is starting",
  working: "Claude is working on it",
  done: "",
  failed: "Claude did not answer",
};

interface CallStatusProps {
  /** The comment or task. */
  id: string;
  request: AgentRequest;
  /** Whether this person can look at the session of the agent. */
  own: boolean;
  canRetry: boolean;
}

/** How far an agent has got with what it was asked to do. */
export function CallStatus({ id, request, own, canRetry }: CallStatusProps) {
  if (request.state === "done") return null;
  return (
    <p role="status" className="text-muted-foreground text-xs">
      {[states[request.state], request.problem].filter(Boolean).join(". ")}
      {own && request.sessionUrl && request.state !== "failed" && (
        <>
          {" "}
          <a
            href={request.sessionUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Watch
          </a>
        </>
      )}
      {canRetry && request.state === "failed" && (
        <Button variant="link" size="xs" onClick={() => void agentApi.retry(id).catch(() => {})}>
          Try again
        </Button>
      )}
    </p>
  );
}
