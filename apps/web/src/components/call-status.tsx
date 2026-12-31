import { type AgentRequest, callsAgent } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { BotIcon, HourglassIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useActors } from "@/hooks/use-sync";
import { agentApi, useOwnAgent } from "@/lib/agent";
import { t, translate } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { LinkButton } from "./link-button";

const states = (agent: string): Record<AgentRequest["state"], string> => ({
  waiting: t("{agent} is being called", { agent }),
  called: t("{agent} is starting", { agent }),
  working: t("{agent} is working on it", { agent }),
  done: "",
  cancelled: "",
  failed: t("{agent} did not answer", { agent }),
});

interface CallStatusProps {
  /** The comment, message or task. */
  id: string;
  request: AgentRequest;
  /** Whether it is the agent of this person. Only they can look at its session, or call it again. */
  own: boolean;
  /** The agent does one automation after the other, and is still at another one. */
  isQueued?: boolean;
}

/** How far an agent has got with what it was asked to do. */
export function CallStatus({ id, request, own, isQueued }: CallStatusProps) {
  const agent = useActors().find(({ id }) => id === request.agentId);
  if (request.state === "done" || request.state === "cancelled") return null;
  const hasFailed = request.state === "failed";
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
      <Badge variant={hasFailed ? "destructive" : "secondary"}>
        {hasFailed ? <BotIcon /> : isQueued ? <HourglassIcon /> : <Spinner aria-hidden="true" />}
        {isQueued ? t("Queued") : states(agent?.name ?? "")[request.state]}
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

/** How far the agent has got with a comment or a message that calls it. */
export function CallOf({ entity }: { entity: LocalEntity<"comment"> | LocalEntity<"message"> }) {
  const ownAgent = useOwnAgent();
  const { id, request, createdBy, pending, data } = entity;
  const own = createdBy === rememberedActor()?.id;
  if (request) return <CallStatus id={id} request={request} own={own} />;
  if (!own || pending || ownAgent || !callsAgent(data.body)) return null;
  return (
    <p className="text-muted-foreground text-xs">
      <a href="/settings/agent" className="underline underline-offset-4">
        {t("Connect your agent")}
      </a>{" "}
      {entity.type === "message"
        ? t("to get an answer to messages like this.")
        : t("to get an answer to comments like this.")}
    </p>
  );
}
