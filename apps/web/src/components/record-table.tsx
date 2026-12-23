import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import {
  type FocusEvent,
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
import { type Field, fieldOf, fieldsOf } from "@/lib/fields";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { columnsOf } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { FieldInput } from "./field-input";
import { Visitors } from "./presence";
import { ProposalTotal } from "./proposal-total";
import { Value } from "./value";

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
  const title = fieldsOf(type).find(({ name }) => name === "title" || name === "name");
  const names = (columns ?? columnsOf(type)).join();
  const isInput = ({ target }: FocusEvent) => target.matches("input, select, textarea");
  if (!title) return null;

  return (
    <div className="@container flex w-full min-w-0 flex-col items-start gap-2">
      <Table aria-label={typeNames[type]} className="@max-lg:block">
        {/* Without columns, the head is only there to sort. */}
        <TableHeader
          className={cn("@max-lg:block", sorting ? "@max-lg:overflow-x-auto" : "@max-lg:sr-only")}
        >
          <TableRow className="@max-lg:flex @max-lg:min-w-max @max-lg:*:h-10 @max-lg:*:content-center">
            {[title, ...fieldsNamed(type, names)].map((field) => (
              <ColumnHead key={field.name} field={field} sorting={sorting} />
            ))}
            {type === "proposal" && <TableHead className="text-right">Total</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody
          className="@max-lg:block"
          onFocus={(event) => isInput(event) && hold()}
          onBlur={(event) => isInput(event) && release()}
        >
          {shown.map((entity) => (
            <Row
              key={entity.id}
              entity={entity}
              title={title}
              columns={names}
              search={search}
              depth={depths?.get(entity.id) ?? 0}
            />
          ))}
        </TableBody>
      </Table>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={showMore}>
          Show more ({hidden})
        </Button>
      )}
    </div>
  );
}

function ColumnHead({ field, sorting }: { field: Field; sorting: Sorting | undefined }) {
  const className = cn(isAmount(field) && "text-right");
  if (!sorting)
    return <TableHead className={cn("text-muted-foreground", className)}>{field.label}</TableHead>;
  const isSorted = sorting.by === field.name;
  const direction = sorting.isDescending ? "descending" : "ascending";
  const Icon = sorting.isDescending ? ArrowDownIcon : ArrowUpIcon;
  return (
    <TableHead
      className={cn("text-muted-foreground", className)}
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

const isEmpty = ({ data }: LocalEntity, { name }: Field) => {
  const value = (data as unknown as Record<string, unknown>)[name];
  return value === null || value === "";
};

interface RowProps {
  entity: LocalEntity;
  title: Field;
  /** One string, so that it stays the same. */
  columns: string;
  search: string;
  depth: number;
}

const Row = memo(function Row(props: RowProps) {
  const { entity, title, columns, search, depth } = props;
  return (
    // Where columns do not fit, the title and the amount are above everything else there is to say.
    <TableRow className="group/row @max-lg:flex @max-lg:flex-wrap @max-lg:items-center @max-lg:gap-x-4 @max-lg:px-3 @max-lg:py-2 @max-lg:before:order-1 @max-lg:before:basis-full">
      <TableCell className="min-w-56 whitespace-normal py-1.5 @max-lg:min-w-0 @max-lg:flex-1 @max-lg:px-0 @max-lg:py-1">
        <span
          className="flex items-center gap-2"
          style={{ paddingLeft: `${Math.min(depth, 10) * 1.25}rem` }}
        >
          <a href={hrefOf(entity) + search} className="font-medium hover:underline">
            <Value entity={entity} field={title} empty="Untitled" />
          </a>
          <Visitors id={entity.id} />
        </span>
      </TableCell>
      {fieldsNamed(entity.type, columns).map((field) => (
        <TableCell
          key={field.name}
          className={cn(
            "py-1.5 @max-lg:p-0",
            field.kind !== "money" && "@max-lg:order-2",
            isEmpty(entity, field) && "@max-lg:hidden",
          )}
        >
          <Cell entity={entity} field={field} />
        </TableCell>
      ))}
      {entity.type === "proposal" && (
        <TableCell className="text-right tabular-nums @max-lg:p-0">
          <ProposalTotal proposal={entity} />
        </TableCell>
      )}
    </TableRow>
  );
});

/** Becomes an input when it is clicked, so that a long table is not full of them. */
function Cell({ entity, field }: { entity: LocalEntity; field: Field }) {
  const [isEditing, setEditing] = useState(false);
  const cell = useRef<HTMLDivElement>(null);
  const isFinished = useRef(false);
  const isClicked = useRef(false);

  useEffect(() => {
    if (isEditing) {
      const input = cell.current?.querySelector<HTMLInputElement | HTMLSelectElement>(
        "input, select",
      );
      input?.focus();
      // With the keyboard, people type, and a calendar would swallow that.
      if (isClicked.current && input?.matches("select, [type^=date]")) openPicker(input);
    } else if (isFinished.current) {
      isFinished.current = false;
      cell.current?.querySelector("button")?.focus();
    }
  }, [isEditing]);

  if (!isEditing) {
    return (
      <div ref={cell}>
        <button
          type="button"
          onClick={(event: MouseEvent) => {
            isClicked.current = event.detail > 0;
            setEditing(true);
          }}
          className={cn(
            "-mx-2 block min-h-9 w-[calc(100%+1rem)] min-w-20 @max-lg:min-h-8 @max-lg:min-w-0 cursor-pointer rounded-lg px-2 text-left tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
            isAmount(field) && "text-right",
          )}
        >
          <span className="sr-only">
            Edit {field.label} of {titleOf(entity)}:{" "}
          </span>
          {(field.kind === "day" || field.kind === "moment") && (
            <span aria-hidden="true" className="mr-1.5 text-muted-foreground @lg:hidden">
              {field.label}
            </span>
          )}
          <Value
            entity={entity}
            field={field}
            // Many are empty. Only the row somebody is at has to say so.
            empty={
              <span className="pointer-fine:opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100">
                –
              </span>
            }
          />
        </button>
      </div>
    );
  }

  const finish = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    // Whoever uses the keyboard goes on from here.
    isFinished.current = true;
    (event.target as HTMLElement).blur();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the input inside is what has the focus
    <div ref={cell} className="min-w-36" onBlur={() => setEditing(false)} onKeyDown={finish}>
      <FieldInput entity={entity} field={field} />
    </div>
  );
}

/** Saves a second click. Not every browser can or wants to. */
function openPicker(input: HTMLInputElement | HTMLSelectElement) {
  try {
    input.showPicker();
  } catch {
    // It opens with another click.
  }
}
