import { type EntityDataByType, isOverdue } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { describeValue, type Field } from "./fields";
import { titleOf } from "./links";
import { Live } from "./presence";
import { useActors, useClient, useEntity } from "./use-sync";
import { useToday } from "./use-today";

interface ValueProps {
  entity: LocalEntity;
  field: Field;
  /** Shown if there is no value. */
  empty?: string;
}

/** A value in an overview. Always up to date, and marked while somebody edits it. */
export function Value({ entity, field, empty = "" }: ValueProps) {
  const { id, type, data } = entity;
  const value = (data as unknown as Record<string, unknown>)[field.name];
  let text = <Text field={field} value={value} />;
  if (value === null || value === "") {
    if (!empty) return null;
    text = <span className="text-muted-foreground">{empty}</span>;
  } else if (type === "task" && field.name === "dueOn") {
    text = <Due task={data as EntityDataByType["task"]}>{text}</Due>;
  }
  return (
    <Live id={id} field={field.name}>
      {text}
    </Live>
  );
}

function Text({ field, value }: { field: Field; value: unknown }) {
  const client = useClient();
  if (field.kind === "link") return <LinkedTitle id={String(value)} />;
  if (field.kind === "actor") return <ActorName field={field} id={String(value)} />;
  return describeValue(client, field, value);
}

/** Follows the other record, so that a new name appears everywhere. */
const LinkedTitle = ({ id }: { id: string }) => titleOf(useEntity(id));

function ActorName({ field, id }: { field: Field; id: string }) {
  useActors();
  return describeValue(useClient(), field, id);
}

function Due({ task, children }: { task: EntityDataByType["task"]; children: React.ReactNode }) {
  return isOverdue(task, useToday()) ? (
    <span className="text-destructive">
      {children}
      <span className="sr-only"> (overdue)</span>
    </span>
  ) : (
    children
  );
}
