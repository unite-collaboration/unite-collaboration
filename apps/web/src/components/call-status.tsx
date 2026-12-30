import type { AgentRequest } from "@unite/contracts";
import { BotIcon, HourglassIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { agentApi } from "@/lib/agent";
import { t, translate } from "@/lib/i18n";
import { LinkButton } from "./link-button";

const states: Record<AgentRequest["state"], string> = {
  waiting: t("Claude is being called"),
  called: t("Claude is starting"),
  working: t("Claude is working on it"),
  done: "",
  cancelled: "",
  failed: t("Claude did not answer"),
};

interface CallStatusProps {
  /** The comment or task. */
  id: string;
  request: AgentRequest;
  /** Whether it is the agent of this person. Only they can look at its session, or call it again. */
  own: boolean;
  /** Claude does one automation after the other, and is still at another one. */
  isQueued?: boolean;
}

/** How far an agent has got with what it was asked to do. */
export function CallStatus({ id, request, own, isQueued }: CallStatusProps) {
  if (request.state === "done" || request.state === "cancelled") return null;
  const hasFailed = request.state === "failed";
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
      <Badge variant={hasFailed ? "destructive" : "secondary"}>
        {hasFailed ? <BotIcon /> : isQueued ? <HourglassIcon /> : <Spinner aria-hidden="true" />}
        {isQueued ? t("Queued") : states[request.state]}
      </Badge>
      {request.problem && translate(request.problem)}
      {own && request.sessionUrl && !hasFailed && (
        <LinkButton
          variant="link"
          size="xs"
          href={request.sessionUrl}
          target="_blank"
          rel="noreferrer"
        >
          {t("Watch")}
        </LinkButton>
      )}
      {own && hasFailed && (
        <Button variant="link" size="xs" onClick={() => void agentApi.retry(id).catch(() => {})}>
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}
