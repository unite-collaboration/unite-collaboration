import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import type { LocalEntity } from "@unite/sync";
import type { ComponentProps, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDayPlanner } from "@/hooks/use-day-planner";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { TaskItem } from "./task-item";

interface DayPlannerProps {
  tasks: readonly LocalEntity<"task">[];
  /** With a `PlannedTask` for each of them. */
  children: ReactNode;
}

/** Around lists of tasks that can be dragged onto a day. The days are only there while somebody holds one. */
export function DayPlanner({ tasks, children }: DayPlannerProps) {
  const { days, active, context } = useDayPlanner(tasks);
  return (
    <DndContext measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} {...context}>
      {children}
      {createPortal(
        <>
          {active && (
            <section
              aria-label={t("Move to another day")}
              data-over-tabs=""
              className="fade-in slide-in-from-bottom-4 fixed inset-x-0 bottom-0 z-40 animate-in border-t bg-background/95 p-3 pb-[max(--spacing(3),var(--bottom))] shadow-lg backdrop-blur-sm duration-150"
            >
              <ul className="mx-auto grid max-w-4xl grid-cols-4 gap-2 sm:grid-cols-8">
                {days.map((day) => (
                  <Day key={day.id} isNow={(active.data.dueOn ?? "undated") === day.id} {...day} />
                ))}
              </ul>
            </section>
          )}
          <DragOverlay dropAnimation={null}>
            {active && (
              // Above the finger, so that the day below stays in sight.
              <div className="-translate-y-9 w-fit max-w-xs rotate-1 cursor-grabbing truncate rounded-xl border bg-card px-4 py-2.5 font-medium text-sm shadow-lg">
                {titleOf(active)}
              </div>
            )}
          </DragOverlay>
        </>,
        document.body,
      )}
    </DndContext>
  );
}

interface DayProps {
  id: string;
  title: string;
  note: string;
  /** Where it already is. */
  isNow: boolean;
}

function Day({ id, title, note, isNow }: DayProps) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <li
      ref={setNodeRef}
      className={cn(
        "flex min-h-16 flex-col items-center justify-center rounded-xl border border-dashed px-1 text-center text-sm transition-colors",
        isNow && "bg-muted/60 text-muted-foreground",
        isOver && "border-ring border-solid bg-muted ring-2 ring-ring/40",
      )}
    >
      <span className="font-medium">{title}</span>
      {note && <span className="text-muted-foreground text-xs">{note}</span>}
    </li>
  );
}

/** A task to tick off that can be dragged onto a day. */
export function PlannedTask(props: Omit<ComponentProps<typeof TaskItem>, "drag">) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: props.task.id,
  });
  return (
    <TaskItem
      {...props}
      drag={{
        ref: setNodeRef,
        linkRef: setActivatorNodeRef,
        listeners,
        describedBy: attributes["aria-describedby"],
        isDragging,
      }}
    />
  );
}
