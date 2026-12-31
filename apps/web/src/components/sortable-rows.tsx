import { closestCenter, DndContext, type DragMoveEvent, KeyboardCode } from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { holdClicks, useAnnouncements, useDragSensors } from "@/hooks/use-drag";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How far to move something sideways to put it one level deeper. */
const STEP_PX = 24;

type Coordinates = typeof sortableKeyboardCoordinates;

/** Up and down goes from row to row, and sideways from level to level. */
const withLevels: Coordinates = (event, args) => {
  const { x, y } = args.currentCoordinates;
  if (event.code === KeyboardCode.Right) return { x: x + STEP_PX, y };
  if (event.code === KeyboardCode.Left) return { x: x - STEP_PX, y };
  const next = sortableKeyboardCoordinates(event, args);
  return next && { x, y: next.y };
};

export interface Drop {
  id: string;
  overId: string;
  /** How many levels to the right. Below zero, to the left. */
  steps: number;
}

interface SortableRowsProps {
  ids: string[];
  /** Whether rows can be inside each other. */
  hasLevels?: boolean;
  onDrag?: (drop: Drop | undefined) => void;
  onDrop: (drop: Drop) => unknown;
  /** What each is called, if they are no records. */
  names?: ReadonlyMap<string, string>;
  /** The table with a `SortableRow` for each of the ids. */
  children: ReactNode;
}

/** Around a table whose rows people put in order themselves, after the block `dashboard-01` of shadcn. */
export function SortableRows({
  ids,
  hasLevels = false,
  onDrag,
  onDrop,
  names,
  children,
}: SortableRowsProps) {
  const letClicksGo = useRef<() => void>(undefined);
  const finish = () => {
    letClicksGo.current?.();
    letClicksGo.current = undefined;
    onDrag?.(undefined);
  };
  // If the rows go away while one of them is moved.
  useEffect(() => () => letClicksGo.current?.(), []);
  const read = ({ active, over, delta }: DragMoveEvent): Drop | undefined =>
    over
      ? {
          id: String(active.id),
          overId: String(over.id),
          steps: hasLevels ? Math.round(delta.x / STEP_PX) : 0,
        }
      : undefined;
  return (
    <DndContext
      sensors={useDragSensors(hasLevels ? withLevels : sortableKeyboardCoordinates)}
      collisionDetection={closestCenter}
      accessibility={useAnnouncements(names)}
      onDragStart={({ active, activatorEvent }) => {
        // Where all of a row moves it, letting go would open it. Not with the keyboard, which sends no click.
        if (!(activatorEvent instanceof KeyboardEvent)) letClicksGo.current = holdClicks();
        onDrag?.({ id: String(active.id), overId: String(active.id), steps: 0 });
      }}
      onDragMove={(event) => onDrag?.(read(event))}
      onDragCancel={finish}
      onDragEnd={(event) => {
        const drop = read(event);
        if (drop && (drop.id !== drop.overId || drop.steps)) onDrop(drop);
        finish();
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

interface SortableRowProps {
  id: string;
  /** What the row is about, for those who cannot see it. */
  name: string;
  className?: string;
  children: ReactNode;
}

/** A row with a handle in front. A click anywhere else opens what its link leads to, if it has one. */
export function SortableRow({ id, name, className, children }: SortableRowProps) {
  const { attributes, listeners, transform, transition, isDragging, ...sortable } = useSortable({
    id,
  });
  return (
    <TableRow
      ref={sortable.setNodeRef}
      data-record={id}
      {...opensLink}
      className={cn("group/row", className, isDragging && "relative z-10 bg-muted!")}
      // Rows only go up and down. How far to the side is told by the indentation.
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
    >
      <TableCell className="w-8 pr-0">
        <Button
          ref={sortable.setActivatorNodeRef}
          variant="ghost"
          size="icon-xs"
          className="cursor-grab touch-none text-muted-foreground pointer-fine:opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100"
          {...attributes}
          {...listeners}
          aria-label={t("Move {name}", { name })}
        >
          <GripVerticalIcon />
        </Button>
      </TableCell>
      {children}
    </TableRow>
  );
}
