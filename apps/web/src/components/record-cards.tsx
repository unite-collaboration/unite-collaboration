import type { LocalEntity } from "@unite/sync";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { useGoal } from "@/hooks/use-goals";
import { useSteady } from "@/hooks/use-steady";
import { useClient, useList } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { dateOfDay, fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { readField } from "@/lib/lists";
import { countDone, tasksInside } from "@/lib/subtasks";
import { cn } from "@/lib/utils";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { StepCell } from "./step-cell";
import { TaskBar } from "./task-progress";
import { PersonOf, Value } from "./value";

interface RecordCardsProps {
  /** All projects, or all goals. */
  entities: readonly LocalEntity[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
}

/** Each project or goal with how far it is. Both rarely change their status, so there are no columns to move them through. */
export function RecordCards({ entities, search = "" }: RecordCardsProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(entities);
  return (
    <div className="flex flex-col items-start gap-2">
      <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-3">
        {shown.map((entity) => (
          <li key={entity.id} className="min-w-0">
            <RecordCard entity={entity} search={search} onStart={hold} onFinish={release} />
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={showMore}>
          {t("Show more ({n})", { n: hidden })}
        </Button>
      )}
    </div>
  );
}

interface RecordCardProps {
  entity: LocalEntity;
  search: string;
  onStart: () => void;
  onFinish: () => void;
}

const isGoal = (entity: LocalEntity): entity is LocalEntity<"goal"> => entity.type === "goal";

const RecordCard = memo(function RecordCard({ entity, search, ...choosing }: RecordCardProps) {
  const { id, type } = entity;
  const status = fieldOf(type, "status");
  const ownerId = readField(entity, { name: "ownerId" });
  return (
    <article
      data-record={id}
      {...opensLink}
      style={useOutline(id)}
      className="lifts group relative flex h-full cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 text-sm"
    >
      <Visitors id={id} className="absolute -top-2 right-3 z-10" />
      <div className="flex flex-col gap-1">
        <h2 className="wrap-anywhere font-medium text-base">
          <a
            href={hrefOf(entity) + search}
            className="rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover:underline"
          >
            <RecordTitle entity={entity} />
          </a>
        </h2>
        {status && (
          <div className="w-fit max-w-full">
            <StepCell entity={entity} field={status} {...choosing} />
          </div>
        )}
      </div>
      {isGoal(entity) && <Standing goal={entity} />}
      <div className="mt-auto flex flex-col gap-3">
        {isGoal(entity) ? <GoalProgress goal={entity} /> : <ProjectProgress id={id} />}
        <div className="flex min-h-6 items-center gap-3 text-muted-foreground text-xs">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 *:min-w-0 *:max-w-full *:truncate">
            <Fact entity={entity} name="companyId" />
            <Fact entity={entity} name="dueOn" label={t("Due")} />
            {isGoal(entity) && <Target goal={entity} />}
          </span>
          {typeof ownerId === "string" && <PersonOf id={ownerId} />}
        </div>
      </div>
    </article>
  );
});

function Fact({ entity, name, label }: { entity: LocalEntity; name: string; label?: string }) {
  const field = fieldOf(entity.type, name);
  if (!field || !readField(entity, field)) return null;
  return (
    <span>
      {label} <Value entity={entity} field={field} />
    </span>
  );
}

/** Where a goal stands, in somebody's own words, or at least how everybody can tell that it is reached. */
function Standing({ goal: { data } }: { goal: LocalEntity<"goal"> }) {
  const text = data.summary || data.measuredBy;
  return text && <p className="wrap-anywhere line-clamp-3 text-muted-foreground">{text}</p>;
}

/** The day, and in red if it has passed and the goal is still open. */
function Target({ goal }: { goal: LocalEntity<"goal"> }) {
  const { daysLeft } = useGoal(goal);
  const { targetOn } = goal.data;
  if (!targetOn) return null;
  return (
    <span className={cn(daysLeft !== undefined && daysLeft < 0 && "text-destructive")}>
      {t("Until {day}", { day: dateOfDay(targetOn) })}
    </span>
  );
}

const GoalProgress = ({ goal }: { goal: LocalEntity<"goal"> }) => (
  <Progress tasks={useGoal(goal).tasks} />
);

function ProjectProgress({ id }: { id: string }) {
  const client = useClient();
  // Drawn anew when any of them changes.
  useList("task");
  return <Progress tasks={tasksInside(client, id)} />;
}

/** Nothing as long as there are no tasks. */
function Progress({ tasks }: { tasks: readonly LocalEntity<"task">[] }) {
  if (!tasks.length) return null;
  return (
    <div className="flex items-center gap-2 text-muted-foreground text-xs tabular-nums">
      <TaskBar tasks={tasks} className="h-1.5 flex-1" />
      {countDone(tasks)}/{tasks.length}
    </div>
  );
}
