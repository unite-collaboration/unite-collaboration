import { displayName, type EntityDataByType, isOverdue } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { useActors, useClient, useEntity } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { describeDay, describeValue, type Field } from "@/lib/fields";
import { titleOf } from "@/lib/links";
import { Live, NamedPerson, Person } from "./presence";

interface ValueProps {
  entity: LocalEntity;
  field: Field;
  /** Shown if there is no value. */
  empty?: ReactNode;
}

/** A value in an overview. Always up to date, and marked while somebody edits it. */
export function Value({ entity, field, empty = "" }: ValueProps) {
  const value = (entity.data as unknown as Record<string, unknown>)[field.name];
  if (isEmpty(value) && !empty) return null;
  return (
    <Live id={entity.id} field={field.name}>
      <Plain entity={entity} field={field} value={value} empty={empty} />
    </Live>
  );
}

const isEmpty = (value: unknown) => value === null || value === "";

/** The same without the mark, also for what is not saved yet. */
export function Plain({ entity, field, value, empty }: ValueProps & { value: unknown }) {
  if (isEmpty(value)) return <span className="text-muted-foreground">{empty}</span>;
  const text = <Text field={field} value={value} />;
  if (entity.type !== "task" || field.name !== "dueOn") return text;
  return <Due task={entity.data as EntityDataByType["task"]}>{text}</Due>;
}

function Text({ field, value }: { field: Field; value: unknown }) {
  const client = useClient();
  switch (field.kind) {
    case "link":
      return <LinkedTitle id={String(value)} />;
    case "actor":
      return <ActorName id={String(value)} />;
    case "day":
      return <Day day={String(value)} />;
    case "choice":
      return (
        <Badge variant="outline">
          {field.name === "direction" &&
            (value === "in" ? <ArrowDownLeftIcon /> : <ArrowUpRightIcon />)}
          {describeValue(client, field, value)}
        </Badge>
      );
    default:
      return describeValue(client, field, value);
  }
}

/** Follows the other record, so that a new name appears everywhere. */
const LinkedTitle = ({ id }: { id: string }) => titleOf(useEntity(id));

function ActorName({ id }: { id: string }) {
  const actors = useActors();
  const actor = actors.find((each) => each.id === id);
  if (!actor) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Person actor={actor} />
      {displayName(actor, actors)}
    </span>
  );
}

/** Only the face, for where the name would be too much. */
export function PersonOf({ id }: { id: string }) {
  const actor = useActors().find((each) => each.id === id);
  return actor ? <NamedPerson actor={actor} /> : null;
}

const Day = ({ day }: { day: string }) => describeDay(day, useToday());

function Due({ task, children }: { task: EntityDataByType["task"]; children: ReactNode }) {
  return isOverdue(task, useToday()) ? (
    <span className="text-destructive">
      {children}
      <span className="sr-only"> (overdue)</span>
    </span>
  ) : (
    children
  );
}
