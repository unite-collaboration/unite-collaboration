import type { LocalEntity } from "@unite/sync";
import { ListChecksIcon } from "lucide-react";
import { useClient, useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { countDone, tasksInside } from "@/lib/subtasks";
import { cn } from "@/lib/utils";

/** With more, the parts would be too narrow to be told apart, so the bar is in one piece. */
const MAX_PARTS = 30;

interface TaskBarProps {
  tasks: readonly LocalEntity<"task">[];
  className?: string;
}

/** How far something has got: a part for each task, with a gap in between. Those that are done are green. */
export function TaskBar({ tasks, className }: TaskBarProps) {
  const done = countDone(tasks);
  const isWhole = tasks.length > MAX_PARTS;
  // What is done comes first, so that the bar fills from the left.
  const parts = isWhole ? [] : tasks.map(({ id }, index) => ({ id, isDone: index < done }));
  return (
    <div
      role="progressbar"
      aria-label={t("Done")}
      aria-valuemin={0}
      aria-valuemax={tasks.length}
      aria-valuenow={done}
      aria-valuetext={t("{done} of {all} done", { done, all: tasks.length })}
      className={cn("flex h-2 w-full gap-1", className)}
    >
      {isWhole && (
        <span className="flex-1 overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full bg-tone-green transition-[width]"
            style={{ width: `${(done / tasks.length) * 100}%` }}
          />
        </span>
      )}
      {parts.map(({ id, isDone }) => (
        <span
          key={id}
          className={cn(
            "min-w-0 flex-1 rounded-full transition-colors",
            isDone ? "bg-tone-green" : "bg-muted-foreground/20",
          )}
        />
      ))}
    </div>
  );
}

/** How many tasks are done, as small as possible, for cards and tables. Nothing if there are none. */
export function TaskCount({ id, className }: { id: string; className?: string }) {
  const client = useClient();
  // Drawn anew when any of them changes.
  useList("task");
  const tasks = tasksInside(client, id);
  if (!tasks.length) return null;
  const counts = { done: countDone(tasks), all: tasks.length };
  return (
    <span
      role="img"
      aria-label={t("{done} of {all} done", counts)}
      title={t("{done} of {all} done", counts)}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-muted-foreground text-xs tabular-nums",
        className,
      )}
    >
      <ListChecksIcon aria-hidden="true" className="size-3.5" />
      {counts.done}/{counts.all}
    </span>
  );
}
