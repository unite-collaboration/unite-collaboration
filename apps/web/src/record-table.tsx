import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PencilIcon } from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { FieldInput } from "./field";
import { type Field, fieldsOf } from "./fields";
import { hrefOf, titleOf, typeNames } from "./links";
import { Visitors } from "./presence";
import { useSteady } from "./use-steady";
import { Value } from "./value";

const MAX_COLUMNS = 5;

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

/** Records of a type, edited right in the table. Others see live who is changing what. */
export function RecordTable({ type, entities, columns, search = "", depths }: RecordTableProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(entities);
  const [title, ...others] = fieldsOf(type).filter(({ kind }) => kind !== "long text");
  const fields = columns
    ? others.filter(({ name }) => columns.includes(name))
    : others.slice(0, MAX_COLUMNS);
  const isInput = ({ target }: FocusEvent) => target.matches("input, select, textarea");
  if (!title) return null;

  return (
    <div className="relative min-w-0 overflow-x-auto text-sm">
      <table aria-label={typeNames[type]} className="w-full text-left">
        <thead className="text-muted-foreground text-xs">
          <tr>
            {[title, ...fields].map(({ name, label }) => (
              <th key={name} className="p-2 font-normal">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          onFocus={(event) => isInput(event) && hold()}
          onBlur={(event) => isInput(event) && release()}
        >
          {shown.map((entity) => (
            <Row
              key={entity.id}
              entity={entity}
              title={title}
              columns={fields.map(({ name }) => name).join()}
              search={search}
              depth={depths?.get(entity.id) ?? 0}
            />
          ))}
        </tbody>
      </table>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={showMore}>
          Show more ({hidden})
        </Button>
      )}
    </div>
  );
}

interface RowProps {
  entity: LocalEntity;
  title: Field;
  /** One string, so that it stays the same. */
  columns: string;
  search: string;
  depth: number;
}

const Row = memo(function Row({ entity, title, columns, search, depth }: RowProps) {
  const names = columns.split(",");
  return (
    <tr className="border-t">
      <td
        className="min-w-48 p-1"
        style={{ paddingLeft: `${Math.min(depth, 10) * 1.25 + 0.25}rem` }}
      >
        <Cell
          entity={entity}
          field={title}
          view={(edit) => (
            <span className="group flex items-center gap-1 px-1">
              <a href={hrefOf(entity) + search} className="font-medium hover:underline">
                <Value entity={entity} field={title} empty="Untitled" />
              </a>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Rename ${titleOf(entity)}`}
                className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                onClick={edit}
              >
                <PencilIcon />
              </Button>
              <Visitors id={entity.id} />
            </span>
          )}
        />
      </td>
      {fieldsOf(entity.type)
        .filter(({ name }) => names.includes(name))
        .map((field) => (
          <td key={field.name} className="p-1">
            <Cell
              entity={entity}
              field={field}
              view={(edit) => (
                <button
                  type="button"
                  onClick={edit}
                  className="block min-h-9 w-full min-w-20 cursor-text rounded-lg px-1 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="sr-only">
                    Edit {field.label} of {titleOf(entity)}:{" "}
                  </span>
                  <Value entity={entity} field={field} empty="–" />
                </button>
              )}
            />
          </td>
        ))}
    </tr>
  );
});

interface CellProps {
  entity: LocalEntity;
  field: Field;
  view: (edit: (event: MouseEvent) => void) => ReactNode;
}

/** Becomes an input when it is clicked, so that a long table is not full of them. */
function Cell({ entity, field, view }: CellProps) {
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

  const edit = (event: MouseEvent) => {
    isClicked.current = event.detail > 0;
    setEditing(true);
  };
  if (!isEditing) return <div ref={cell}>{view(edit)}</div>;

  const finish = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    // Whoever uses the keyboard goes on from here.
    isFinished.current = true;
    (event.target as HTMLElement).blur();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the input inside is what has the focus
    <div ref={cell} onBlur={() => setEditing(false)} onKeyDown={finish}>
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
