import type { LocalEntity } from "@unite/sync";
import { type DragEvent, memo, type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemFooter, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";
import { fieldOf } from "../fields";
import { hrefOf, titleOf } from "../links";
import { Live, useOutline, Visitors } from "../presence";
import { Value } from "./value";

/** Cards per column, until somebody asks for more. */
const STEP = 50;
const DRAG_TYPE = "application/x-unite-record";

export interface BoardColumn {
  id: string;
  title: string;
  /** For example what everything in it is worth. */
  note?: string;
  entities: readonly LocalEntity[];
  footer?: ReactNode;
}

interface BoardProps {
  columns: BoardColumn[];
  /** Names of the fields to show on a card besides the title. */
  details: string[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
  /** `afterId` is the card above the place where it was dropped, or null at the top. */
  onMove: (id: string, columnId: string, afterId: string | null) => void;
}

export function Board({ columns, details, search = "", onMove }: BoardProps) {
  return (
    <div className="grid flex-1 auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 md:auto-cols-[minmax(11rem,1fr)] overflow-x-auto pb-2">
      {columns.map((column) => (
        <Column
          key={column.id}
          column={column}
          details={details.join()}
          search={search}
          onMove={onMove}
        />
      ))}
    </div>
  );
}

interface ColumnProps {
  column: BoardColumn;
  details: string;
  search: string;
  onMove: BoardProps["onMove"];
}

function Column({ column, details, search, onMove }: ColumnProps) {
  const [count, setCount] = useState(STEP);
  /** Where a card would go: after this one, at the top (null), or nowhere (undefined). */
  const [after, setAfter] = useState<string | null>();
  const { id, title, note, entities, footer } = column;
  const shown = entities.slice(0, count);

  function over(event: DragEvent) {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    const cards = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-card]")];
    const above = cards.filter((card) => {
      const { top, height } = card.getBoundingClientRect();
      return top + height / 2 < event.clientY;
    });
    setAfter(above.at(-1)?.dataset.card ?? null);
  }

  function drop(event: DragEvent) {
    const dropped = event.dataTransfer.getData(DRAG_TYPE);
    if (!dropped) return;
    event.preventDefault();
    setAfter(undefined);
    // On its own place, or right below it, nothing changes.
    if (after !== dropped) onMove(dropped, id, after ?? null);
  }

  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-2 rounded-2xl bg-muted/50 p-2"
      onDragOver={over}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAfter(undefined);
      }}
      onDrop={drop}
    >
      <header className="flex items-center gap-1.5 px-2 py-1 text-sm">
        <h2 className="truncate font-medium">{title}</h2>
        <Badge variant="secondary">{entities.length}</Badge>
        {note && <span className="ml-auto text-muted-foreground text-xs tabular-nums">{note}</span>}
      </header>
      <DropLine active={after === null} />
      {shown.map((entity) => (
        <div key={entity.id} data-card={entity.id} className="flex flex-col gap-2">
          <Card entity={entity} details={details} search={search} />
          <DropLine active={after === entity.id} />
        </div>
      ))}
      {entities.length > count && (
        <Button variant="ghost" size="sm" onClick={() => setCount(count + STEP)}>
          Show more ({entities.length - count})
        </Button>
      )}
      {footer}
    </section>
  );
}

const DropLine = ({ active }: { active: boolean }) => (
  <div aria-hidden="true" className={cn("-my-1.5 h-1 rounded-full", active && "bg-ring")} />
);

interface CardProps {
  entity: LocalEntity;
  details: string;
  search: string;
}

const Card = memo(function Card({ entity, details, search }: CardProps) {
  const { id, type } = entity;
  const fields = details.split(",").flatMap((name) => fieldOf(type, name) ?? []);
  const isSet = (name: string) => (entity.data as unknown as Record<string, unknown>)[name] != null;
  const known = fields.filter(({ name }) => isSet(name));
  return (
    <Item
      variant="outline"
      size="xs"
      className="bg-card"
      style={useOutline(id)}
      render={
        <a
          href={hrefOf(entity) + search}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(DRAG_TYPE, id);
            event.dataTransfer.effectAllowed = "move";
          }}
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
        <ItemFooter className="flex-wrap justify-start gap-x-3 text-muted-foreground text-xs">
          {known.map((field) => (
            <Value key={field.name} entity={entity} field={field} />
          ))}
        </ItemFooter>
      )}
    </Item>
  );
});
