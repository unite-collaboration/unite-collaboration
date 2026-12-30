import { displayName, type EntityDataByType, isOverdue, stepOfMeeting } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, RepeatIcon, StarIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useActors, useClient, useEntity } from "@/hooks/use-sync";
import { useNow, useToday } from "@/hooks/use-today";
import { describeDay, describeValue, type Field, labelOf, nameOfOption } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { readField } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { Choice } from "./choice";
import { Live, NamedPerson, Person } from "./presence";
import { RecordBadge } from "./record-badge";

interface ValueProps {
  entity: LocalEntity;
  field: Field;
  /** Shown if there is no value. */
  empty?: ReactNode;
}

/** A value in an overview. Always up to date, and marked while somebody edits it. */
export function Value({ entity, field, empty = "" }: ValueProps) {
  const value = readField(entity, field);
  if (isEmpty(value) && !empty) return null;
  return (
    <Live id={entity.id} field={field.name}>
      <Plain entity={entity} field={field} value={value} empty={empty} />
    </Live>
  );
}

const isEmpty = (value: unknown) =>
  value === null || value === "" || value === false || (Array.isArray(value) && !value.length);

/** The same without the mark, also for what is not saved yet. */
export function Plain({ entity, field, value, empty }: ValueProps & { value: unknown }) {
  if (isEmpty(value)) return <span className="text-muted-foreground">{empty}</span>;
  const text = <Shown field={field} value={value} />;
  // How far a meeting is follows from the clock, too.
  if (entity.type === "meeting" && field.name === "status") {
    return <Step meeting={{ ...(entity.data as Meeting), status: value as Meeting["status"] }} />;
  }
  if (entity.type !== "task" || field.name !== "dueOn") return text;
  return <Due task={entity.data as EntityDataByType["task"]}>{text}</Due>;
}

/** Only what is there, for wherever a value can be chosen. */
export function Shown({ field, value }: { field: Field; value: unknown }) {
  const client = useClient();
  switch (field.kind) {
    case "link":
      return <LinkedRecord id={String(value)} />;
    case "actor":
      return <ActorName id={String(value)} />;
    case "day":
      return <Day day={String(value)} />;
    case "moment":
      // Of a meeting, sometimes only the day is known.
      return String(value).length === "2027-01-31".length ? (
        <Day day={String(value)} />
      ) : (
        describeValue(client, field, value)
      );
    case "flag":
      if (!value) return null;
      return field.name === "important" ? (
        <StarIcon aria-label={field.label} className="inline size-4 text-tone-amber" />
      ) : (
        <CheckIcon aria-label={field.label} className="inline size-4 text-tone-green" />
      );
    case "choice":
      return <Choice field={field.name} option={String(value)} />;
    case "choices":
      return (
        <span className="inline-flex flex-wrap gap-1 align-middle">
          {String(value)
            .split(",")
            .map((option) => (
              <Choice key={option} field={field.name} option={option} />
            ))}
        </span>
      );
    default:
      return describeValue(client, field, value);
  }
}

/** Follows the other record, so that a new name appears everywhere. */
function LinkedRecord({ id }: { id: string }) {
  const entity = useEntity(id);
  return entity ? <RecordBadge entity={entity} /> : null;
}

function ActorName({ id }: { id: string }) {
  const actors = useActors();
  const actor = actors.find((each) => each.id === id);
  if (!actor) return null;
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <Person actor={actor} />
      {displayName(actor, actors, language)}
    </span>
  );
}

/** Only the face, for where the name would be too much. */
export function PersonOf({ id }: { id: string }) {
  const actor = useActors().find((each) => each.id === id);
  return actor ? <NamedPerson actor={actor} /> : null;
}

type Meeting = EntityDataByType["meeting"];

const Step = ({ meeting }: { meeting: Meeting }) => (
  <Choice field="status" option={stepOfMeeting(meeting, useNow())} />
);

const Day = ({ day }: { day: string }) => describeDay(day, useToday());

function Due({ task, children }: { task: EntityDataByType["task"]; children: ReactNode }) {
  const isLate = isOverdue(task, useToday());
  if (!isLate && !task.rhythm) return children;
  return (
    <span className={cn("whitespace-nowrap", isLate && "text-destructive")}>
      {children}
      {task.rhythm && (
        <RepeatIcon
          aria-label={`${labelOf("rhythm")}: ${nameOfOption(task.rhythm)}`}
          className="ml-1 inline size-3.5 align-[-0.125em]"
        />
      )}
      {isLate && <span className="sr-only"> ({t("overdue")})</span>}
    </span>
  );
}
