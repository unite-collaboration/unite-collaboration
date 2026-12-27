import { DndContext, DragOverlay, MeasuringStrategy, useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemFooter, ItemTitle } from "@/components/ui/item";
import { useBoard } from "@/hooks/use-board";
import { useAnnouncements, useDragSensors } from "@/hooks/use-drag";
import { useToday } from "@/hooks/use-today";
import { badgeTones, columnTones, type Look, textTones } from "@/lib/choices";
import { type Field, fieldOf, isWorthShowing, labelFor, needsLabel } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { NextStep } from "./next-step";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { TaskCount } from "./task-progress";
import { PersonOf, Value } from "./value";

/** Cards per column, until somebody asks for more. */
const STEP = 50;
/** In pixels, what is left of a column that was scrolled to. */
const GAP = 16;
const DAY_MS = 86_400_000;

interface BoardColumn {
  id: string;
  title: string;
  look: Look;
  /** For example what everything in it is worth. */
  note?: string | undefined;
  entities: readonly LocalEntity[];
  /** Where what is finished gathers: how many days back it is shown, until somebody asks for the rest. */
  days?: number | undefined;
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
  /** Makes one from its title, written right where it will be. */
  onAdd?: (title: string, columnId: string) => unknown;
  /** Instead, for what needs more than a title: opens a form. */
  onCreate?: (columnId: string) => void;
  addLabel: string;
}

interface RecentColumn extends BoardColumn {
  /** How many were finished longer ago, and are not shown. */
  older: number;
}

/** What was finished long ago would only be in the way. Nothing is hidden without saying how much. */
function useRecent(all: BoardColumn[]) {
  const [unfolded, setUnfolded] = useState<readonly string[]>([]);
  const today = useToday();
  const columns = all.map((column): RecentColumn => {
    if (!column.days || unfolded.includes(column.id)) return { ...column, older: 0 };
    const start = Date.parse(`${today}T00:00:00`) - column.days * DAY_MS;
    const entities = column.entities.filter(
      ({ data }) => !("closedAt" in data && data.closedAt && Date.parse(data.closedAt) < start),
    );
    return { ...column, entities, older: column.entities.length - entities.length };
  });
  return { columns, showOlder: (id: string) => setUnfolded((ids) => [...ids, id]) };
}

/**
 * Columns with cards that can be dragged with the mouse, a finger or the keyboard. Every column scrolls by
 * itself, so that its name always stays in sight. Where the next card would be, somebody can write one.
 */
export function Board(props: BoardProps) {
  const { details, search = "", isOrdered = false, onMove, onAdd, onCreate, addLabel } = props;
  const { columns, showOlder } = useRecent(props.columns);
  const entities = useMemo(
    () => new Map(columns.flatMap((column) => column.entities.map((each) => [each.id, each]))),
    [columns],
  );
  const { cards, activeId, handlers } = useBoard({
    cards: Object.fromEntries(columns.map((each) => [each.id, each.entities.map(({ id }) => id)])),
    isOrdered,
    onMove,
  });
  // On a phone, only one column is in sight. It must not be an empty one, when the board opens and with every other filter. After
  // that, nothing moves by itself: somebody may be about to empty a column.
  const row = useRef<HTMLDivElement>(null);
  const shownFor = useRef<string>(undefined);
  const firstFull = columns.findIndex((column) => column.entities.length > 0);
  useEffect(() => {
    const column = row.current?.children[firstFull] as HTMLElement | undefined;
    if (!row.current || !column || shownFor.current === search) return;
    shownFor.current = search;
    if (row.current.scrollWidth <= row.current.clientWidth) return;
    const isInSight = column.offsetLeft + column.offsetWidth <= row.current.clientWidth;
    row.current.scrollTo({ left: isInSight ? 0 : column.offsetLeft - GAP });
  }, [firstFull, search]);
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
        ref={row}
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
            isDragging={active !== undefined}
            onAdd={onAdd}
            onCreate={onCreate}
            addLabel={addLabel}
            onOlder={showOlder}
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

interface ColumnProps extends Pick<BoardProps, "onAdd" | "onCreate" | "addLabel"> {
  column: RecentColumn;
  cards: LocalEntity[];
  details: string;
  search: string;
  isDragging: boolean;
  onOlder: (columnId: string) => void;
}

function Column(props: ColumnProps) {
  const { column, cards, details, search, isDragging, onAdd, onCreate, addLabel, onOlder } = props;
  const { id, title, look, days, older } = column;
  const note = column.note ?? (older > 0 && days ? t("Last {n} days", { n: days }) : undefined);
  const Icon = look.icon;
  const [count, setCount] = useState(STEP);
  const { setNodeRef, isOver } = useDroppable({ id });
  const section = useRef<HTMLElement>(null);
  const shown = cards.slice(0, count);
  return (
    <section
      ref={(element) => {
        section.current = element;
        setNodeRef(element);
      }}
      aria-label={title}
      className={cn(
        "group/column flex min-h-0 min-w-0 snap-start flex-col rounded-2xl transition-shadow",
        columnTones[look.tone],
        isOver && "ring-2 ring-ring/40",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-1.5 px-4 pt-3 pb-2 text-sm">
        {Icon && (
          <Icon aria-hidden="true" className={cn("size-4 shrink-0", textTones[look.tone])} />
        )}
        <h2 className="shrink-0 font-medium">{title}</h2>
        <Badge className={badgeTones[look.tone]}>{cards.length}</Badge>
        {note && (
          <span
            className={cn(
              "text-muted-foreground text-xs tabular-nums",
              // An amount needs a line of its own, or it would run into the next column.
              column.note ? "order-last basis-full" : "ml-auto min-w-0 text-right",
            )}
          >
            {note}
          </span>
        )}
        {/* In a long column, the outline of a new card is far below. */}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("{label} in {column}", { label: addLabel, column: title })}
          className={cn("-mr-1.5", (!note || column.note) && "ml-auto")}
          onClick={() =>
            onCreate ? onCreate(id) : section.current?.querySelector("textarea")?.focus()
          }
        >
          <PlusIcon />
        </Button>
      </header>
      <SortableContext items={shown.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pt-2 pb-1">
          {shown.map((entity) => (
            <SortableCard key={entity.id} entity={entity} details={details} search={search} />
          ))}
          {cards.length > count && (
            <Button variant="ghost" size="sm" onClick={() => setCount(count + STEP)}>
              {t("Show more ({n})", { n: cards.length - count })}
            </Button>
          )}
          {cards.length <= count && older > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onOlder(id)}>
              {t("Show older ({n})", { n: older })}
            </Button>
          )}
          {!isDragging && onCreate && (
            <button
              type="button"
              aria-label={t("{label} in {column}", { label: addLabel, column: title })}
              className={cn(
                newCard,
                "text-muted-foreground",
                cards.length > 0 && "pointer-fine:not-focus-visible:opacity-0",
              )}
              onClick={() => onCreate(id)}
            >
              {`+ ${addLabel}`}
            </button>
          )}
          {!isDragging && onAdd && (
            <NewCard
              label={addLabel}
              column={title}
              isAlone={cards.length === 0}
              onAdd={(text) => onAdd(text, id)}
            />
          )}
        </div>
      </SortableContext>
    </section>
  );
}

/** The outline of the card it will become. It appears when somebody points at the column. */
const newCard =
  "min-h-19 shrink-0 cursor-pointer rounded-2xl border border-muted-foreground/30 border-dashed bg-card/60 text-base text-foreground outline-none transition-opacity placeholder:text-muted-foreground hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover/column:opacity-100! md:text-sm";

interface NewCardProps {
  label: string;
  column: string;
  isAlone: boolean;
  onAdd: (title: string) => unknown;
}

/**
 * Somebody writes the title where it will be. After Enter, there
 * is room for the next one. What was typed counts, also without Enter.
 */
function NewCard({ label, column, isAlone, onAdd }: NewCardProps) {
  const add = (input: HTMLTextAreaElement) => {
    const title = input.value.trim();
    input.value = "";
    if (title) onAdd(title);
  };
  return (
    <textarea
      rows={1}
      maxLength={500}
      aria-label={t("{label} in {column}", { label, column })}
      placeholder={`+ ${label}`}
      autoComplete="off"
      className={cn(
        newCard,
        "field-sizing-content resize-none px-3 py-2.5 leading-5 focus:cursor-text focus:border-ring focus:border-solid focus:bg-card focus:opacity-100 focus:ring-[3px] focus:ring-ring/50",
        // In the middle, until somebody writes where the title will be.
        "not-focus:placeholder-shown:py-6.75 not-focus:placeholder-shown:text-center",
        !isAlone && "pointer-fine:not-focus:opacity-0",
      )}
      onBlur={(event) => add(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          add(event.currentTarget);
        } else if (event.key === "Escape") {
          event.currentTarget.value = "";
          event.currentTarget.blur();
        }
      }}
    />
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
      data-record={props.entity.id}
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
  const known = fields.filter((field) => isWorthShowing(field, entity.data));
  const hasTasks = type === "task" || type === "project";
  return (
    <Item
      variant="outline"
      size="xs"
      className="lifts relative bg-card [-webkit-touch-callout:none]"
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
          <RecordTitle entity={entity} />
        </ItemTitle>
      </ItemContent>
      {/* On the edge, so that nobody takes it for whose card it is. */}
      <Visitors id={id} className="absolute -top-2 right-3 z-10" />
      {type === "opportunity" && <NextStep id={id} className="basis-full text-xs" />}
      {(known.length > 0 || hasTasks) && (
        <ItemFooter className="min-w-0 items-end text-muted-foreground text-xs has-[>:only-child:empty]:hidden">
          <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 *:min-w-0 *:max-w-full">
            {hasTasks && <TaskCount id={id} />}
            {known.filter(isFact).map((field) => (
              <span key={field.name} className="truncate">
                {needsLabel(field, entity.data) && `${labelFor(field, entity.data)} `}
                <Value entity={entity} field={field} />
              </span>
            ))}
          </span>
          {known
            .filter((field) => !isFact(field))
            .map((field) => (
              // Never with an outline: that would look like somebody who is here.
              <PersonOf key={field.name} id={String(read(entity, field.name))} />
            ))}
        </ItemFooter>
      )}
    </Item>
  );
});
