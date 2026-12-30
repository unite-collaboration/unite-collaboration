import type { LocalEntity } from "@unite/sync";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/components/ui/toast";
import { useIsQueued, useStart } from "@/hooks/use-automations";
import { useChange } from "@/hooks/use-change";
import { useActors, useClient, useEntity } from "@/hooks/use-sync";
import { agentApi, useOwnAgent } from "@/lib/agent";
import {
  isMine,
  type Run,
  type RunState,
  requestOf,
  runLooks,
  stateOfRun,
} from "@/lib/automations";
import { textTones } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { CallStatus } from "./call-status";
import { RecordBadge } from "./record-badge";
import { TaskItem } from "./task-item";
import { PersonOf } from "./value";
import { WithMentions } from "./with-mentions";

/** How far a run is, as an icon with its word. */
export function RunStateName({ state, className }: { state: RunState; className?: string }) {
  const { name, tone, icon: Icon } = runLooks[state];
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <Icon
        aria-hidden="true"
        className={cn("size-4 shrink-0", textTones[tone], state === "running" && "animate-spin")}
      />
      <span className="truncate">{name}</span>
    </span>
  );
}

interface RunCardProps {
  run: Run;
  /** On the page of what it was about, which does not have to be named again. */
  isAtRecord?: boolean;
}

/**
 * One time Claude worked on an automation: what it said, and the task it has for its person. At a record, where there may be
 * several, it says which automation it was, and what is finished takes only one line until somebody wants to read it.
 */
export function RunCard({ run, isAtRecord }: RunCardProps) {
  return isAtRecord && stateOfRun(run) === "done" ? (
    <FinishedRun run={run} />
  ) : (
    <OpenRun run={run} isAtRecord={isAtRecord} />
  );
}

function FinishedRun({ run }: { run: Run }) {
  const actors = useActors();
  const automation = useEntity(run.data.automationId);
  const { answer } = requestOf(run);
  const { icon: Icon, tone, name } = runLooks.done;
  return (
    <Collapsible className="min-w-0 rounded-2xl border text-sm">
      <CollapsibleTrigger className="group/run flex min-h-11 w-full min-w-0 items-center gap-2 rounded-2xl px-4 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <Icon aria-label={name} className={cn("size-4 shrink-0", textTones[tone])} />
        <span className="min-w-0 truncate font-medium">{automation && titleOf(automation)}</span>
        {!isMine(actors, run) && <PersonOf id={run.createdBy} />}
        <Ago at={run.createdAt} className="shrink-0 text-muted-foreground text-xs" />
        <ChevronDownIcon
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open/run:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col items-start gap-1 px-4 pb-3">
          <Answer text={answer ?? ""} />
          <Again run={run} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

const Answer = ({ text, className }: { text: string; className?: string }) => (
  <p className={cn("wrap-anywhere whitespace-pre-line leading-relaxed", className)}>
    <WithMentions text={text} known={[]} />
  </p>
);

function OpenRun({ run, isAtRecord }: RunCardProps) {
  const actors = useActors();
  const about = useEntity(run.data.aboutId);
  const automation = useEntity(isAtRecord ? run.data.automationId : null);
  const isQueued = useIsQueued(run);
  const agent = useOwnAgent();
  const request = requestOf(run);
  const state = stateOfRun(run);
  const own = isMine(actors, run);
  const task = useEntity(request.taskId, "task");
  const change = useChange();
  const finish = (id: string, done: boolean) =>
    task?.id === id && change(task, { status: done ? "done" : "next" });
  const { answer } = request;
  return (
    <article
      aria-label={runLooks[state].name}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl border px-4 py-3 text-sm",
        state === "asks" && "overflow-hidden",
      )}
    >
      <header className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1.5 text-muted-foreground text-xs">
        {automation && (
          <a
            href={hrefOf(automation)}
            className="min-w-0 truncate rounded-sm font-medium text-foreground text-sm outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {titleOf(automation)}
          </a>
        )}
        {state === "done" || state === "asks" || state === "cancelled" ? (
          <RunStateName
            state={state}
            className={cn("text-foreground", !automation && "font-medium text-sm")}
          />
        ) : (
          <CallStatus
            id={run.id}
            request={request}
            own={own && agent !== undefined}
            isQueued={isQueued}
          />
        )}
        {!own && <PersonOf id={run.createdBy} />}
        <Ago at={run.createdAt} />
        {run.data.byItself && <span>{t("automatic")}</span>}
        {about && !isAtRecord && <About entity={about} />}
        {own && state === "running" && <Cancel run={run} />}
        {state !== "running" && state !== "failed" && <Again run={run} />}
      </header>
      {answer && state !== "running" && <Answer text={answer} />}
      {task && state === "asks" && (
        <ul className="-mx-4 -mb-3 border-t">
          <TaskItem
            task={task}
            fields={own ? ["dueOn"] : ["assigneeId"]}
            onFinish={(id, done) => void finish(id, done)}
            goesWhenDone
          />
        </ul>
      )}
    </article>
  );
}

const About = ({ entity }: { entity: LocalEntity }) => (
  <a
    href={hrefOf(entity)}
    data-record={entity.id}
    className="flex min-w-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
  >
    <RecordBadge entity={entity} className="hover:bg-muted" />
  </a>
);

/** What Claude has not begun is simply gone. Otherwise it stops with its next step, and what it has done already stays. */
function Cancel({ run }: { run: Run }) {
  const client = useClient();
  const hasBegun = requestOf(run).state === "working";
  const cancel = async () => {
    if (!hasBegun) return void client.delete("run", run.id);
    try {
      await agentApi.cancel(run.id);
      toast.add({ title: t("Stopped. What Claude has already changed stays.") });
    } catch {
      toast.add({ type: "error", title: t("Claude could not be stopped") });
    }
  };
  return (
    <Button
      variant="link"
      size="xs"
      className="text-muted-foreground"
      onClick={() => void cancel()}
    >
      {hasBegun ? t("Stop") : t("Cancel")}
    </Button>
  );
}

/** The same once more, with one's own Claude: also where its button is not offered any more. An open question is then out of date. */
function Again({ run }: { run: Run }) {
  const start = useStart();
  const agent = useOwnAgent();
  const { automationId, aboutId } = run.data;
  const automation = useEntity(automationId);
  const about = useEntity(aboutId);
  const client = useClient();
  const actors = useActors();
  const { needsYou, taskId } = requestOf(run);
  const again = async () => {
    if (needsYou && taskId && isMine(actors, run)) await client.delete("task", taskId);
    await start(automationId, aboutId);
  };
  if (!agent || !automation || (aboutId && !about)) return null;
  return (
    <Button
      variant="link"
      size="xs"
      className="px-0 text-muted-foreground"
      onClick={() => void again()}
    >
      {t("Run again")}
    </Button>
  );
}
