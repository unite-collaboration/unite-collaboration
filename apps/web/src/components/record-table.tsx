import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Sorting } from "@/hooks/use-sorting";
import { useSteady } from "@/hooks/use-steady";
import { type Field, fieldOf, titleFieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { columnsOf, readField } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { extraColumns } from "./extra-columns";
import { FieldInput } from "./field-input";
import { isPicked } from "./picker";
import { Live, Mark, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { TableFrame } from "./table-frame";
import { Plain } from "./value";

interface RecordTableProps {
  type: EntityType;
  entities: readonly LocalEntity[];
  /** Names of the fields to show besides the title. */
  columns?: string[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
  /** How far to indent each record. */
  depths?: ReadonlyMap<string, number> | undefined;
  /** How the list is sorted, if people can choose that. */
  sorting?: Sorting;
}

/** Records of a type. The title opens one, everything else is edited right here, live. */
export function RecordTable({
  type,
  entities,
  columns,
  search = "",
  depths,
  sorting,
}: RecordTableProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(entities);
  const title = titleFieldOf(type);
  const names = (columns ?? columnsOf(type)).join();
  if (!title) return null;
  const fields = fieldsNamed(type, names);
  const extra = extraColumns[type];
  const width = fields.reduce(
    (sum, field) => sum + widthOf(field),
    TITLE_WIDTH + (extra?.width ?? 0),
  );
  const extraHead = extra && (
    <TableHead
      className={cn("text-muted-foreground", extra.isAmount && "text-right")}
      style={{ width: `${extra.width}rem` }}
    >
      {extra.title}
    </TableHead>
  );

  return (
    <div className="@container flex w-full min-w-0 flex-col items-start gap-2">
      <TableFrame>
        {/* The columns do not depend on what is in them: nothing moves while somebody edits. */}
        <Table
          aria-label={typeNames[type]}
          className="min-w-(--width) table-fixed @max-lg:block @max-lg:min-w-0"
          style={{ "--width": `${width}rem` } as CSSProperties}
        >
          {/* Without columns, the head is only there to sort. */}
          <TableHeader
            className={cn("@max-lg:block", sorting ? "@max-lg:overflow-x-auto" : "@max-lg:sr-only")}
          >
            <TableRow className="@max-lg:flex @max-lg:min-w-max @max-lg:*:h-10 @max-lg:*:content-center">
              <ColumnHead field={title} width={undefined} sorting={sorting} />
              {extra?.isFirst && extraHead}
              {fields.map((field) => (
                <ColumnHead
                  key={field.name}
                  field={field}
                  width={widthOf(field)}
                  sorting={sorting}
                />
              ))}
              {!extra?.isFirst && extraHead}
            </TableRow>
          </TableHeader>
          <TableBody className="@max-lg:block">
            {shown.map((entity) => (
              <Row
                key={entity.id}
                entity={entity}
                title={title}
                columns={names}
                search={search}
                depth={depths?.get(entity.id) ?? 0}
                onStart={hold}
                onFinish={release}
              />
            ))}
          </TableBody>
        </Table>
      </TableFrame>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={showMore}>
          {t("Show more ({n})", { n: hidden })}
        </Button>
      )}
    </div>
  );
}

/** In rem. The title has whatever is left. */
const TITLE_WIDTH = 16;
const widths: Record<Field["kind"], number> = {
  choice: 10,
  actor: 12,
  link: 12,
  day: 9.5,
  moment: 13,
  money: 8.5,
  number: 8.5,
  flag: 7,
  time: 7,
  text: 13,
  "long text": 16,
};
const widthOf = ({ kind }: Field) => widths[kind];

interface ColumnHeadProps {
  field: Field;
  width: number | undefined;
  sorting: Sorting | undefined;
}

function ColumnHead({ field, width, sorting }: ColumnHeadProps) {
  const className = cn(isAmount(field) && "text-right");
  const style = width ? { width: `${width}rem` } : undefined;
  if (!sorting)
    return (
      <TableHead className={cn("text-muted-foreground", className)} style={style}>
        {field.label}
      </TableHead>
    );
  const isSorted = sorting.by === field.name;
  const direction = sorting.isDescending ? "descending" : "ascending";
  const Icon = sorting.isDescending ? ArrowDownIcon : ArrowUpIcon;
  return (
    <TableHead
      className={cn("text-muted-foreground @max-lg:w-auto!", className)}
      style={style}
      aria-sort={isSorted ? direction : "none"}
    >
      <Button
        variant="ghost"
        size="sm"
        className="group/head -mx-2 h-7 px-2"
        onClick={() => sorting.toggle(field.name)}
      >
        {field.label}
        <Icon
          data-icon="inline-end"
          aria-hidden="true"
          className={cn(
            "text-muted-foreground",
            !isSorted &&
              "opacity-0 group-hover/head:opacity-50 group-focus-visible/head:opacity-50",
          )}
        />
      </Button>
    </TableHead>
  );
}

const fieldsNamed = (type: EntityType, names: string) =>
  names.split(",").flatMap((name) => fieldOf(type, name) ?? []);

const isAmount = ({ kind }: Field) => kind === "money" || kind === "number";

const isEmpty = (entity: LocalEntity, field: Field) => {
  const value = readField(entity, field);
  return value === null || value === "" || value === false;
};

interface RowProps {
  entity: LocalEntity;
  title: Field;
  /** One string, so that it stays the same. */
  columns: string;
  search: string;
  depth: number;
  /** While somebody edits, all rows stay where they are. */
  onStart: () => void;
  onFinish: () => void;
}

const Row = memo(function Row(props: RowProps) {
  const { entity, title, columns, search, depth, onStart, onFinish } = props;
  const extra = extraColumns[entity.type];
  const Extra = extra?.Cell;
  const extraCell = Extra && (
    <TableCell
      className={cn("@max-lg:p-0", extra?.isAmount ? "text-right tabular-nums" : "@max-lg:order-2")}
    >
      <Extra entity={entity} />
    </TableCell>
  );
  return (
    // Where columns do not fit, the title and the amount are above everything else there is to say.
    <TableRow
      data-record={entity.id}
      className="group/row @max-lg:flex @max-lg:flex-wrap @max-lg:items-center @max-lg:gap-x-4 @max-lg:px-3 @max-lg:py-2 @max-lg:before:order-1 @max-lg:before:basis-full"
    >
      <TableCell className="whitespace-normal py-1.5 @max-lg:min-w-0 @max-lg:flex-1 @max-lg:px-0 @max-lg:py-1">
        <span
          className="flex items-center gap-2"
          style={{ paddingLeft: `${Math.min(depth, 10) * 1.25}rem` }}
        >
          <a href={hrefOf(entity) + search} className="font-medium hover:underline">
            <Live id={entity.id} field={title.name}>
              <RecordTitle entity={entity} />
            </Live>
          </a>
          <Visitors id={entity.id} except={columns.split(",")} />
        </span>
      </TableCell>
      {extra?.isFirst && extraCell}
      {fieldsNamed(entity.type, columns).map((field) => (
        <TableCell
          key={field.name}
          className={cn(
            "py-1.5 @max-lg:p-0",
            field.kind !== "money" && "@max-lg:order-2",
            isEmpty(entity, field) && "@max-lg:hidden",
          )}
        >
          <Cell entity={entity} field={field} onStart={onStart} onFinish={onFinish} />
        </TableCell>
      ))}
      {!extra?.isFirst && extraCell}
    </TableRow>
  );
});

interface CellProps extends Pick<RowProps, "entity" | "onStart" | "onFinish"> {
  field: Field;
}

/**
 * Becomes an input when it is clicked, so that a long table is not full of them. The input lies on top of
 * the value, which keeps its place, so that nothing around it moves.
 */
function Cell({ entity, field, onStart, onFinish }: CellProps) {
  const [isEditing, setEditing] = useState(false);
  const cell = useRef<HTMLDivElement>(null);
  const isFinished = useRef(false);
  const isClicked = useRef(false);

  useEffect(() => {
    if (isEditing) {
      // A list to choose from opens by itself.
      if (isPicked(field)) return;
      const input = cell.current?.querySelector("input");
      input?.focus();
      // With the keyboard, people type, and a calendar would swallow that.
      if (isClicked.current && input?.matches("[type^=date]")) openPicker(input);
    } else if (isFinished.current) {
      isFinished.current = false;
      cell.current?.querySelector("button")?.focus();
    }
  }, [isEditing, field]);

  const start = (event: MouseEvent) => {
    isClicked.current = event.detail > 0;
    onStart();
    setEditing(true);
  };
  const end = () => {
    onFinish();
    setEditing(false);
  };
  const finish = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    // Whoever uses the keyboard goes on from here.
    isFinished.current = true;
    (event.target as HTMLElement).blur();
  };

  return (
    <div ref={cell} className="relative -mx-2">
      <button
        type="button"
        onClick={start}
        className={cn(
          "block h-9 w-full cursor-pointer truncate rounded-lg px-2 text-left tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 @max-lg:h-8",
          isAmount(field) && "text-right",
          isEditing && "invisible",
        )}
      >
        <span className="sr-only">
          {t("Edit {field} of {title}", { field: field.label, title: titleOf(entity) })}:{" "}
        </span>
        {(field.kind === "day" || field.kind === "moment") && (
          <span aria-hidden="true" className="mr-1.5 text-muted-foreground @lg:hidden">
            {field.label}
          </span>
        )}
        <Plain
          entity={entity}
          field={field}
          value={readField(entity, field)}
          // Many are empty. Only the row somebody is at has to say so.
          empty={
            <span className="pointer-fine:opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100">
              –
            </span>
          }
        />
      </button>
      <Mark id={entity.id} field={field.name} />
      {isEditing && (
        // biome-ignore lint/a11y/noStaticElementInteractions: the input inside is what has the focus
        <div
          className={cn(
            "absolute inset-y-0 z-10 w-full rounded-lg bg-background",
            // Where cells are only as wide as their value, there has to be room to write.
            "@max-lg:w-max @max-lg:min-w-36",
            isAmount(field) ? "right-0" : "left-0",
          )}
          onKeyDown={isPicked(field) ? undefined : finish}
        >
          <FieldInput
            entity={entity}
            field={field}
            onDone={end}
            defaultOpen
            className={cn(
              // One less, because of the edge.
              "h-full w-full rounded-lg px-[7px] text-sm tabular-nums md:text-sm",
              isAmount(field) && "text-right",
            )}
          />
        </div>
      )}
    </div>
  );
}

/** Saves a second click. Not every browser can or wants to. */
function openPicker(input: HTMLInputElement) {
  try {
    input.showPicker();
  } catch {
    // It opens with another click.
  }
}
