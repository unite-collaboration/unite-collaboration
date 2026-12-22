import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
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
import { cn } from "@/lib/utils";
import { type Field, fieldOf, fieldsOf } from "../fields";
import { hrefOf, titleOf, typeNames } from "../links";
import { columnsOf } from "../lists";
import { Visitors } from "../presence";
import { useSteady } from "../use-steady";
import { FieldInput } from "./field-input";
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
}

/** Records of a type. The title opens one, everything else is edited right here, live. */
export function RecordTable({ type, entities, columns, search = "", depths }: RecordTableProps) {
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
            <TableHead>{title.label}</TableHead>
            {fieldsNamed(type, names).map((field) => (
              <TableHead key={field.name} className={cn(isAmount(field) && "text-right")}>
                {field.label}
              </TableHead>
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
}

const Row = memo(function Row({ entity, title, columns, search, depth }: RowProps) {
  return (
    <TableRow>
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
          <ProposalTotal proposal={entity as LocalEntity<"proposal">} />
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
