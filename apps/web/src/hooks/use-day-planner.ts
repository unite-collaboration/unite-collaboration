import {
  type CollisionDetection,
  type DragEndEvent,
  KeyboardCode,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { addDays } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useRef, useState } from "react";
import { describeDay } from "@/lib/fields";
import { locale, t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { useChange } from "./use-change";
import { holdClicks, isSlowTap, useAnnouncements, useDragSensors } from "./use-drag";
import { useToday } from "./use-today";

const DAYS = 7;
const UNDATED = "undated";

/** The day the middle of what is dragged is above. None of them, as long as it is elsewhere. */
const dayBelow: CollisionDetection = ({
  pointerCoordinates,
  collisionRect,
  droppableContainers,
  droppableRects,
}) => {
  const { x, y } = pointerCoordinates ?? {
    x: collisionRect.left + collisionRect.width / 2,
    y: collisionRect.top + collisionRect.height / 2,
  };
  const found = droppableContainers.find(({ id }) => {
    const rect = droppableRects.get(id);
    return rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  });
  return found ? [{ id: found.id }] : [];
};

const steps: Record<string, number> = {
  [KeyboardCode.Right]: 1,
  [KeyboardCode.Down]: 1,
  [KeyboardCode.Left]: -1,
  [KeyboardCode.Up]: -1,
};

/** The arrows go from day to day. */
const nextDay =
  (ids: string[]): KeyboardCoordinateGetter =>
  (event, { context: { over, droppableRects, collisionRect } }) => {
    const step = steps[event.code];
    if (!step || !collisionRect) return undefined;
    event.preventDefault();
    const index = over ? ids.indexOf(String(over.id)) + step : 0;
    const rect = droppableRects.get(ids[Math.max(0, Math.min(index, ids.length - 1))] ?? "");
    return (
      rect && {
        x: rect.left + (rect.width - collisionRect.width) / 2,
        y: rect.top + (rect.height - collisionRect.height) / 2,
      }
    );
  };

/** Moving tasks to another day. As long as somebody holds one, there are days to drop it on. */
export function useDayPlanner(tasks: readonly LocalEntity<"task">[]) {
  const today = useToday();
  const change = useChange();
  const [activeId, setActiveId] = useState<string>();
  const letClicksGo = useRef<() => void>(undefined);
  const days = [
    ...Array.from({ length: DAYS }, (_, index) => {
      const id = addDays(today, index);
      const date = new Date(`${id}T00:00:00`);
      return {
        id,
        title:
          index < 2
            ? describeDay(id, today)
            : date.toLocaleDateString(locale, { weekday: "short" }),
        note: date.toLocaleDateString(locale, { day: "numeric", month: "short" }),
      };
    }),
    { id: UNDATED, title: t("Without a date"), note: "" },
  ];
  const ids = days.map(({ id }) => id);

  const reset = () => {
    letClicksGo.current?.();
    letClicksGo.current = undefined;
    setActiveId(undefined);
  };
  const end = (event: DragEndEvent) => {
    const { active, over } = event;
    const task = tasks.find(({ id }) => id === active.id);
    reset();
    if (!task) return;
    if (isSlowTap(event)) return navigate(hrefOf(task));
    if (!over) return;
    const dueOn = over.id === UNDATED ? null : String(over.id);
    if (dueOn !== task.data.dueOn) void change(task, { dueOn });
  };

  return {
    days,
    active: tasks.find(({ id }) => id === activeId),
    context: {
      sensors: useDragSensors(nextDay(ids)),
      collisionDetection: dayBelow,
      accessibility: useAnnouncements(
        new Map(days.map(({ id, title, note }) => [id, `${title} ${note}`.trim()])),
      ),
      onDragStart: ({ active }: Pick<DragEndEvent, "active">) => {
        letClicksGo.current = holdClicks();
        setActiveId(String(active.id));
      },
      onDragEnd: end,
      onDragCancel: reset,
    },
  };
}
