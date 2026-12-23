import { DndContext, DragOverlay, MeasuringStrategy, useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { LocalEntity } from "@unite/sync";
import { memo, type ReactNode, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemFooter, ItemTitle } from "@/components/ui/item";
import { useBoard } from "@/hooks/use-board";
import { useAnnouncements, useDragSensors } from "@/hooks/use-drag";
import { type Field, fieldOf } from "@/lib/fields";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Live, useOutline, Visitors } from "./presence";
import { PersonOf, Value } from "./value";

/** Cards per column, until somebody asks for more. */
const STEP = 50;

interface BoardColumn {
  id: string;
  title: string;
  /** For example what everything in it is worth. */
  note?: string | undefined;
  entities: readonly LocalEntity[];
  footer?: ReactNode;
}

interface BoardProps {
  columns: BoardColumn[];
  /** Names of the fields to show on a card besides the title. */
  details: string[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
  /** Whether people decide about the order within a column. */
  isOrdered?: boolean;
  /** `afterId` is the card above the place where it was dropped, or null at the top. */
  onMove: (id: string, columnId: string, afterId: string | null) => Promise<unknown>;
}

/**
 * Columns with cards that can be dragged with the mouse, a finger or the keyboard. Every column scrolls by
 * itself, so that its name and the way to add something always stay in sight.
 */
export function Board({ columns, details, search = "", isOrdered = false, onMove }: BoardProps) {
  const entities = useMemo(
    () => new Map(columns.flatMap((column) => column.entities.map((each) => [each.id, each]))),
    [columns],
  );
  const { cards, activeId, handlers } = useBoard({
    cards: Object.fromEntries(columns.map((each) => [each.id, each.entities.map(({ id }) => id)])),
    isOrdered,
    onMove,
  });
  const names = details.join();
  const active = activeId === undefined ? undefined : entities.get(activeId);
  return (
    <DndContext
      sensors={useDragSensors()}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={useAnnouncements(new Map(columns.map(({ id, title }) => [id, title])))}
      {...handlers}
    >
      <div
        className={cn(
          // `relative` keeps what only screen readers see inside of what scrolls.
          "relative -mx-4 grid min-h-0 flex-1 auto-cols-[82%] grid-flow-col grid-rows-[minmax(0,1fr)] gap-3 overflow-x-auto px-4 sm:auto-cols-[minmax(13rem,1fr)]",
          !active && "snap-x snap-mandatory scroll-px-4 sm:snap-none",
        )}
      >
        {columns.map((column) => (
          <Column
            key={column.id}
            column={column}
            cards={(cards[column.id] ?? []).flatMap((id) => entities.get(id) ?? [])}
            details={names}
            search={search}
          />
        ))}
      </div>
      {createPortal(
        <DragOverlay>
          {active && (
            <div className="rotate-2 cursor-grabbing rounded-2xl shadow-lg">
              <Card entity={active} details={names} search={search} />
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

interface ColumnProps {
  column: BoardColumn;
  cards: LocalEntity[];
  details: string;
  search: string;
}

function Column({ column: { id, title, note, footer }, cards, details, search }: ColumnProps) {
  const [count, setCount] = useState(STEP);
  const { setNodeRef, isOver } = useDroppable({ id });
  const shown = cards.slice(0, count);
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      className={cn(
        "flex min-h-0 min-w-0 snap-start flex-col rounded-2xl bg-muted/50 transition-colors",
        isOver && "bg-muted",
      )}
    >
      <header className="flex items-center gap-1.5 px-4 pt-3 pb-2 text-sm">
        <h2 className="truncate font-medium">{title}</h2>
        <Badge variant="secondary">{cards.length}</Badge>
        {note && <span className="ml-auto text-muted-foreground text-xs tabular-nums">{note}</span>}
      </header>
      <SortableContext items={shown.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 py-1">
          {shown.map((entity) => (
            <SortableCard key={entity.id} entity={entity} details={details} search={search} />
          ))}
          {cards.length > count && (
            <Button variant="ghost" size="sm" onClick={() => setCount(count + STEP)}>
              Show more ({cards.length - count})
            </Button>
          )}
        </div>
      </SortableContext>
      {footer && <div className="flex flex-col p-2">{footer}</div>}
    </section>
  );
}

interface CardProps {
  entity: LocalEntity;
  details: string;
  search: string;
  /** What has the focus when a card is moved with the keyboard, and how that works. */
  linkRef?: (element: HTMLElement | null) => void;
  describedBy?: string;
}

function SortableCard(props: CardProps) {
  const { attributes, listeners, transform, transition, isDragging, ...sortable } = useSortable({
    id: props.entity.id,
  });
  return (
    <div
      ref={sortable.setNodeRef}
      className={cn("touch-manipulation rounded-2xl", isDragging && "opacity-40")}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
    >
      <Card
        {...props}
        linkRef={sortable.setActivatorNodeRef}
        describedBy={attributes["aria-describedby"]}
      />
    </div>
  );
}

const read = ({ data }: LocalEntity, name: string) =>
  (data as unknown as Record<string, unknown>)[name];

/** Of people, a card shows the face, on the right. */
const isFact = ({ kind }: Field) => kind !== "actor";

const Card = memo(function Card(props: CardProps) {
  const { entity, details, search, linkRef, describedBy } = props;
  const { id, type } = entity;
  const fields = details.split(",").flatMap((name) => fieldOf(type, name) ?? []);
  const known = fields.filter(({ name }) => read(entity, name) != null);
  return (
    <Item
      variant="outline"
      size="xs"
      className="bg-card [-webkit-touch-callout:none]"
      style={useOutline(id)}
      // The browser would drag the address instead of the card.
      render={
        <a
          ref={linkRef}
          aria-describedby={describedBy}
          href={hrefOf(entity) + search}
          draggable={false}
        />
      }
    >
      <ItemContent>
        <ItemTitle className="line-clamp-3 wrap-anywhere">
          <Live id={id} field={fieldOf(type, "title") ? "title" : "name"}>
            {titleOf(entity)}
          </Live>
        </ItemTitle>
      </ItemContent>
      <Visitors id={id} />
      {known.length > 0 && (
        <ItemFooter className="items-end text-muted-foreground text-xs">
          <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
            {known.filter(isFact).map((field) => (
              <Value key={field.name} entity={entity} field={field} />
            ))}
          </span>
          {known
            .filter((field) => !isFact(field))
            .map((field) => (
              <Live key={field.name} id={id} field={field.name}>
                <PersonOf id={String(read(entity, field.name))} />
              </Live>
            ))}
        </ItemFooter>
      )}
    </Item>
  );
});
