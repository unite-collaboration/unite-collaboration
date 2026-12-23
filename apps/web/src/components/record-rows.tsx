import type { LocalEntity } from "@unite/sync";
import type { ReactNode } from "react";
import { fieldOf } from "@/lib/fields";
import { hrefOf } from "@/lib/links";
import { RecordIcon, RecordTitle } from "./record-badge";
import { Value } from "./value";

interface RecordRowProps {
  entity: LocalEntity;
  /** Names of the fields worth knowing besides the title. */
  fields?: readonly string[] | undefined;
  /** Below the title. */
  children?: ReactNode;
  /** Beside it, such as a button. */
  action?: ReactNode;
}

/** A record in a short list on the page of another one, for reading and following. */
export function RecordRow({ entity, fields = [], children, action }: RecordRowProps) {
  const shown = fields.flatMap((name) => fieldOf(entity.type, name) ?? []);
  return (
    <li
      data-record={entity.id}
      className="flex items-center gap-2 pr-2 transition-colors hover:bg-muted/50"
    >
      <a
        href={hrefOf(entity)}
        className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg px-4 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="mr-auto flex min-w-0 items-baseline gap-2">
            <RecordIcon entity={entity} className="translate-y-0.5" />
            <span className="wrap-anywhere min-w-0 font-medium">
              <RecordTitle entity={entity} />
            </span>
          </span>
          {shown.map((field) => (
            <span key={field.name} className="text-muted-foreground empty:hidden">
              <Value entity={entity} field={field} />
            </span>
          ))}
        </span>
        {children}
      </a>
      {action}
    </li>
  );
}

/** Several of them. Nothing at all if there are none. */
export const RecordRows = ({
  entities,
  fields,
}: {
  entities: readonly LocalEntity[];
  fields?: readonly string[] | undefined;
}) => (
  <ul className="flex flex-col divide-y">
    {entities.map((entity) => (
      <RecordRow key={entity.id} entity={entity} fields={fields} />
    ))}
  </ul>
);
