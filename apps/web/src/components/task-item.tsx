import type { LocalEntity } from "@unite/sync";
import { Checkbox } from "@/components/ui/checkbox";
import { opensLink } from "@/lib/click";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Visitors } from "./presence";
import { TaskCount } from "./task-progress";
import { Value } from "./value";

interface TaskItemProps {
  task: LocalEntity<"task">;
  /** Names of the fields worth knowing besides the title. */
  fields: readonly string[];
  onFinish: (id: string, done: boolean) => void;
}

/** Ticks off a task right where it is listed. */
export function TaskCheckbox({ task, onFinish }: Omit<TaskItemProps, "fields">) {
  return (
    <Checkbox
      checked={task.data.status === "done"}
      aria-label={t("Done: {title}", { title: titleOf(task) })}
      onCheckedChange={(checked) => onFinish(task.id, checked)}
    />
  );
}

/** The link to a task, with what matters about it. */
export function TaskLink({ task, fields }: Omit<TaskItemProps, "onFinish">) {
  const shown = fields.flatMap((name) => fieldOf("task", name) ?? []);
  return (
    <a
      href={hrefOf(task)}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span
        className={cn(
          "wrap-anywhere mr-auto font-medium",
          task.data.status === "done" && "text-muted-foreground line-through",
        )}
      >
        {titleOf(task)}
      </span>
      <Visitors id={task.id} />
      <TaskCount id={task.id} />
      {shown.map((field) => (
        <span key={field.name} className="text-muted-foreground empty:hidden">
          <Value entity={task as LocalEntity} field={field} />
        </span>
      ))}
    </a>
  );
}

/** A task to tick off, in a list. */
export function TaskItem({ task, fields, onFinish }: TaskItemProps) {
  return (
    <li
      data-record={task.id}
      {...opensLink}
      className="flex cursor-pointer items-center gap-3 px-4 transition-colors hover:bg-muted/50"
    >
      <TaskCheckbox task={task} onFinish={onFinish} />
      <TaskLink task={task} fields={fields} />
    </li>
  );
}
