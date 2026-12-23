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
import { SortableRow } from "./sortable-rows";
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
  /** Whether rows can be moved by hand. Needs `SortableRows` around it. */
  isSortable?: boolean;
}

/** Records of a type. The title opens one, everything else is edited right here, live. */
export function RecordTable({
  type,
  entities,
  columns,
  search = "",
  depths,
  sorting,
  isSortable = false,
}: RecordTableProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(entities);
  const title = fieldsOf(type).find(({ name }) => name === "title" || name === "name");
  const names = (columns ?? columnsOf(type)).join();
  const isInput = ({ target }: FocusEvent) => target.matches("input, select, textarea");
  if (!title) return null;

  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <Table aria-label={typeNames[type]}>
        <TableHeader>
          <TableRow>
            {isSortable && (
              <TableHead className="w-8">
                <span className="sr-only">Move</span>
              </TableHead>
            )}
            {[title, ...fieldsNamed(type, names)].map((field) => (
              <ColumnHead key={field.name} field={field} sorting={sorting} />
            ))}
            {type === "proposal" && <TableHead className="text-right">Total</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody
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
              isSortable={isSortable}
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
  if (!sorting) return <TableHead className={className}>{field.label}</TableHead>;
  const isSorted = sorting.by === field.name;
  const direction = sorting.isDescending ? "descending" : "ascending";
  const Icon = sorting.isDescending ? ArrowDownIcon : ArrowUpIcon;
  return (
    <TableHead className={className} aria-sort={isSorted ? direction : "none"}>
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

interface RowProps {
  entity: LocalEntity;
  title: Field;
  /** One string, so that it stays the same. */
  columns: string;
  search: string;
  depth: number;
  isSortable: boolean;
}

const Row = memo(function Row(props: RowProps) {
  const { entity, title, columns, search, depth, isSortable } = props;
  const cells = (
    <>
      <TableCell className="min-w-56 whitespace-normal">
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
        <TableCell key={field.name}>
          <Cell entity={entity} field={field} />
        </TableCell>
      ))}
      {entity.type === "proposal" && (
        <TableCell className="text-right tabular-nums">
          <ProposalTotal proposal={entity} />
        </TableCell>
      )}
    </>
  );
  if (!isSortable) return <TableRow>{cells}</TableRow>;
  return (
    <SortableRow id={entity.id} name={titleOf(entity)}>
      {cells}
    </SortableRow>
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
            "-mx-2 block min-h-9 w-[calc(100%+1rem)] min-w-20 cursor-pointer rounded-lg px-2 text-left tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
            isAmount(field) && "text-right",
          )}
        >
          <span className="sr-only">
            Edit {field.label} of {titleOf(entity)}:{" "}
          </span>
          <Value entity={entity} field={field} empty="–" />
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
