import type { DraggableSyntheticListeners } from "@dnd-kit/core";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, Undo2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useSwipe } from "@/hooks/use-swipe";
import { useClient } from "@/hooks/use-sync";
import { offerUndo } from "@/hooks/use-undo";
import { lookOf, textTones } from "@/lib/choices";
import { opensLink } from "@/lib/click";
import { type Field, fieldOf, labelFor } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { readField } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { Visitors } from "./presence";
import { SwipeHint } from "./swipe-hint";
import { TaskCount } from "./task-progress";
import { PersonOf, Value } from "./value";

interface TaskItemProps {
  task: LocalEntity<"task">;
  /** Names of the fields worth knowing besides the title. */
  fields: readonly string[];
  onFinish: (id: string, done: boolean) => void;
  /** Where it is out of sight once it is done, so that ticking it off can be taken back. */
  goesWhenDone?: boolean;
  /** At the end, such as a button. */
  action?: ReactNode;
  /** Set by `PlannedTask`, which can be dragged. */
  drag?: Drag;
}

interface Drag {
  ref: (element: HTMLElement | null) => void;
  /** What has the focus when it is moved with the keyboard, and how that works. */
  linkRef: (element: HTMLElement | null) => void;
  describedBy: string;
  listeners: DraggableSyntheticListeners;
  isDragging: boolean;
}

/** Ticks off a task right where it is listed. */
export function TaskCheckbox({ task, onFinish }: Pick<TaskItemProps, "task" | "onFinish">) {
  return (
    <Checkbox
      checked={task.data.status === "done"}
      aria-label={t("Done: {title}", { title: titleOf(task) })}
      onCheckedChange={(checked) => onFinish(task.id, checked)}
    />
  );
}

/** The link to a task, with what matters about it. */
export function TaskLink({ task, fields, drag }: Pick<TaskItemProps, "task" | "fields" | "drag">) {
  const isWaiting = task.data.status === "waiting";
  const shown = fields
    .filter((name) => !isWaiting || name !== "dueOn")
    .flatMap((name) => fieldOf("task", name) ?? []);
  return (
    <a
      href={hrefOf(task)}
      // The browser would drag the address instead of the task.
      {...(drag && {
        ref: drag.linkRef,
        "aria-describedby": drag.describedBy,
        draggable: false,
      })}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span
        className={cn(
          "wrap-anywhere mr-auto font-medium max-md:basis-full",
          task.data.status === "done" && "text-muted-foreground line-through",
        )}
      >
        {titleOf(task)}
      </span>
      <Visitors id={task.id} />
      <TaskCount id={task.id} />
      {shown.map((field) => (
        <Fact key={field.name} task={task} field={field} />
      ))}
      {isWaiting && <Waiting task={task} />}
    </a>
  );
}

/** On a phone it is all below the title, and a person is a face on the right, as on a card. */
function Fact({ task, field }: Pick<TaskItemProps, "task"> & { field: Field }) {
  const id = field.kind === "actor" ? String(readField(task as LocalEntity, field) ?? "") : "";
  return (
    <>
      <span
        className={cn("text-muted-foreground empty:hidden max-md:text-xs", id && "max-md:hidden")}
      >
        <Value entity={task as LocalEntity} field={field} />
      </span>
      {id && (
        <span className="ml-auto md:hidden">
          <PersonOf id={id} />
        </span>
      )}
    </>
  );
}

/** Whose turn it is and when to ask, or everybody would think that they have to do it by then. */
function Waiting({ task }: Pick<TaskItemProps, "task">) {
  const name = task.data.waitingFor;
  const askOn = task.data.dueOn && fieldOf("task", "dueOn");
  const { tone, icon: Icon } = lookOf("status", "waiting");
  return (
    <span className="text-muted-foreground max-md:text-xs">
      <span className={cn("inline-flex items-center gap-1 align-bottom", textTones[tone])}>
        {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" />}
        {name ? t("waiting for {name}", { name }) : t("waiting")}
      </span>
      {askOn && (
        <>
          {" · "}
          <span className="whitespace-nowrap">
            {labelFor(askOn, task.data)} <Value entity={task as LocalEntity} field={askOn} />
          </span>
        </>
      )}
    </span>
  );
}

/** A task to tick off, in a list. */
export function TaskItem({ task, fields, onFinish, action, drag, goesWhenDone }: TaskItemProps) {
  const { onMouseDown, onTouchStart, ...listeners } = drag?.listeners ?? {};
  const client = useClient();
  const title = titleOf(task);
  const isDone = task.data.status === "done";
  const finish = () => {
    const { status } = task.data;
    onFinish(task.id, !isDone);
    offerUndo(isDone ? t("Open again: {title}", { title }) : t("Done: {title}", { title }), () => {
      void client.update("task", task.id, { status });
    });
  };
  const { handlers, pulled, isEnough } = useSwipe(finish);
  return (
    <li
      ref={drag?.ref}
      data-record={task.id}
      {...opensLink}
      {...listeners}
      {...handlers}
      onTouchStart={(event) => {
        handlers.onTouchStart(event);
        onTouchStart?.(event);
      }}
      style={pulled ? { translate: `${pulled}px` } : undefined}
      onMouseDown={(event) => {
        opensLink.onMouseDown(event);
        onMouseDown?.(event);
      }}
      className={cn(
        "relative flex cursor-pointer touch-pan-y items-center gap-3 px-4 transition-colors hover:bg-muted/50",
        drag && "select-none [-webkit-touch-callout:none]",
        drag?.isDragging && "opacity-40",
      )}
    >
      <TaskCheckbox task={task} onFinish={goesWhenDone ? finish : onFinish} />
      <TaskLink task={task} fields={fields} {...(drag && { drag })} />
      {action}
      <SwipeHint icon={isDone ? Undo2Icon : CheckIcon} pulled={pulled} isEnough={isEnough} />
    </li>
  );
}
