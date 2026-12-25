import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { type CSSProperties, memo, useState } from "react";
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
import { opensLink } from "@/lib/click";
import { type Field, fieldOf, labelFor, titleFieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { columnsOf, readField } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { extraColumns } from "./extra-columns";
import { FieldInput } from "./field-input";
import { Live, Mark, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { TableFrame } from "./table-frame";
import { TaskCount } from "./task-progress";
import { Plain, Value } from "./value";

interface RecordTableProps {
  type: EntityType;
  entities: readonly LocalEntity[];
  /** Names of the fields to show besides the title. */
  columns?: string[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
  /** How far to indent each record. */
  depths?: ReadonlyMap<string, number> | undefined;
  /** Next to the panel of a record, where there is less room than on a page of its own. */
  isNarrow?: boolean;
  /** How the list is sorted, if people can choose that. */
  sorting?: Sorting;
}

/** Records of a type. A click anywhere in a row opens it. Only its status or stage can be changed right here. */
export function RecordTable({
  type,
  entities,
  columns,
  search = "",
  depths,
  isNarrow = false,
  sorting,
}: RecordTableProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(entities);
  const title = titleFieldOf(type);
  const names = (columns ?? columnsOf(type)).join();
  if (!title) return null;
  const fields = fieldsNamed(type, names);
  const extra = extraColumns[type] ?? [];
  const widthOf = (field: Field) =>
    (isNarrow ? narrow[field.kind] : undefined) ?? usualWidthOf(field);
  const width =
    (isNarrow ? NARROW_TITLE_WIDTH : TITLE_WIDTH) +
    fields.reduce((sum, field) => sum + widthOf(field), 0) +
    extra.reduce((sum, column) => sum + column.width, 0);
  const extraHeads = (isFirst: boolean) =>
    extra
      .filter((column) => Boolean(column.isFirst) === isFirst)
      .map((column) => (
        <TableHead
          key={column.title}
          // Where there are no columns, the head is only there to sort.
          className={cn("text-muted-foreground @max-lg:hidden", column.isAmount && "text-right")}
          style={{ width: `${column.width}rem` }}
        >
          {column.title}
        </TableHead>
      ));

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
              {extraHeads(true)}
              {fields.map((field) => (
                <ColumnHead
                  key={field.name}
                  field={field}
                  width={widthOf(field)}
                  sorting={sorting}
                />
              ))}
              {extraHeads(false)}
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
const NARROW_TITLE_WIDTH = 11;
const narrow: Partial<Record<Field["kind"], number>> = { choice: 8.75, actor: 10 };
const widths: Record<Field["kind"], number> = {
  choice: 10,
  choices: 14,
  actor: 12,
  link: 12,
  day: 9.5,
  moment: 13,
  money: 8.5,
  number: 8.5,
  flag: 7,
  time: 7,
  times: 10,
  text: 13,
  "long text": 16,
};
/** What is always shorter than others of its kind. */
const shorter: Record<string, number> = {
  companyId: 11,
  role: 9,
  email: 11,
  phone: 8.5,
  dueOn: 10.5,
  measuredBy: 11,
  summary: 13.5,
};
const usualWidthOf = ({ kind, name }: Field) => shorter[name] ?? widths[kind];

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

const isText = ({ kind }: Field) => kind === "text" || kind === "long text";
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
  const extraCells = (isFirst: boolean) =>
    (extraColumns[entity.type] ?? [])
      .filter((column) => Boolean(column.isFirst) === isFirst)
      .map(({ title: name, isAmount: isNumber, Cell: Extra }) => (
        <TableCell
          key={name}
          className={cn(
            "@max-lg:max-w-full @max-lg:p-0 @max-lg:empty:hidden",
            isNumber ? "text-right tabular-nums" : "@max-lg:order-2",
          )}
        >
          <Extra entity={entity} />
        </TableCell>
      ));
  return (
    // Where columns do not fit, the title and the amount are above everything else there is to say.
    <TableRow
      data-record={entity.id}
      {...opensLink}
      className="group/row cursor-pointer @max-lg:flex @max-lg:flex-wrap @max-lg:items-center @max-lg:gap-x-4 @max-lg:px-3 @max-lg:py-2 @max-lg:before:order-1 @max-lg:before:basis-full"
    >
      <TableCell className="whitespace-normal py-1.5 @max-lg:min-w-0 @max-lg:flex-1 @max-lg:px-0 @max-lg:py-1">
        <span
          className={cn(
            "flex items-center gap-2",
            // The name of the main task needs a line of its own if there is not enough room.
            "parentId" in entity.data && "flex-wrap gap-y-0.5",
          )}
          style={{ paddingLeft: `${Math.min(depth, 10) * 1.25}rem` }}
        >
          <a href={hrefOf(entity) + search} className="font-medium group-hover/row:underline">
            <Live id={entity.id} field={title.name}>
              <RecordTitle entity={entity} />
            </Live>
          </a>
          {(entity.type === "task" || entity.type === "project") && <TaskCount id={entity.id} />}
          <Visitors id={entity.id} except={columns.split(",")} />
          <MainTask entity={entity} />
        </span>
      </TableCell>
      {extraCells(true)}
      {fieldsNamed(entity.type, columns).map((field) => (
        <TableCell
          key={field.name}
          className={cn(
            // Whatever is long must not push the list out of the screen.
            "py-1.5 @max-lg:max-w-full @max-lg:p-0",
            field.kind !== "money" && "@max-lg:order-2",
            isEmpty(entity, field) && "@max-lg:hidden",
          )}
        >
          <Cell entity={entity} field={field} onStart={onStart} onFinish={onFinish} />
        </TableCell>
      ))}
      {extraCells(false)}
    </TableRow>
  );
});

/** Where a subtask is listed without the task it is a step of. */
function MainTask({ entity }: { entity: LocalEntity }) {
  const field = fieldOf("task", "parentId");
  if (entity.type !== "task" || !field) return null;
  return (
    <span className="min-w-0 truncate text-muted-foreground empty:hidden">
      <Value entity={entity} field={field} />
    </span>
  );
}

interface CellProps extends Pick<RowProps, "entity" | "onStart" | "onFinish"> {
  field: Field;
}

/** An overview is for reading, and for moving on what is in it. Everything else is changed on its page. */
const isStep = ({ name }: Field) => name === "status" || name === "stage";

function Cell({ entity, field, onStart, onFinish }: CellProps) {
  if (isStep(field)) {
    return <StepCell entity={entity} field={field} onStart={onStart} onFinish={onFinish} />;
  }
  return (
    <div
      className={cn(
        "truncate tabular-nums",
        isAmount(field) && "text-right",
        isText(field) && "@max-lg:line-clamp-2 @max-lg:whitespace-normal",
      )}
    >
      {(field.kind === "day" || field.kind === "moment") && (
        <span
          aria-hidden="true"
          className={cn(
            "mr-1.5 text-muted-foreground",
            // What a waiting task has is not the deadline the column speaks of.
            labelFor(field, entity.data) === field.label && "@lg:hidden",
          )}
        >
          {labelFor(field, entity.data)}
        </span>
      )}
      <Value entity={entity} field={field} />
    </div>
  );
}

/**
 * Becomes a list to choose from when it is clicked, so that a long table is not full of them. It lies on top
 * of the value, which keeps its place, so that nothing around it moves.
 */
function StepCell({ entity, field, onStart, onFinish }: CellProps) {
  const [isEditing, setEditing] = useState(false);
  const start = () => {
    onStart();
    setEditing(true);
  };
  const end = () => {
    onFinish();
    setEditing(false);
  };

  return (
    <div className="relative -mx-2">
      <button
        type="button"
        onClick={start}
        className={cn(
          "block h-9 w-full cursor-pointer truncate rounded-lg px-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 @max-lg:h-8",
          isEditing && "invisible",
        )}
      >
        <span className="sr-only">
          {t("Edit {field} of {title}", { field: field.label, title: titleOf(entity) })}:{" "}
        </span>
        <Plain entity={entity} field={field} value={readField(entity, field)} />
      </button>
      <Mark id={entity.id} field={field.name} />
      {isEditing && (
        // Where cells are only as wide as their value, there has to be room to choose.
        <div className="absolute inset-y-0 left-0 z-10 w-full rounded-lg bg-background @max-lg:w-max @max-lg:min-w-36">
          <FieldInput
            entity={entity}
            field={field}
            onDone={end}
            defaultOpen
            // One less, because of the edge.
            className="h-full w-full rounded-lg px-[7px] text-sm md:text-sm"
          />
        </div>
      )}
    </div>
  );
}
