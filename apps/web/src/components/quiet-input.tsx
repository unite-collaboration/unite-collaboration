import type { LocalEntity } from "@unite/sync";
import { useField } from "@/hooks/use-field";
import { type Field, fromInput } from "@/lib/fields";
import { cn } from "@/lib/utils";
import { AnyInput } from "./field-input";
import { useOutline } from "./presence";
import { Plain } from "./value";

/** Looks like text until somebody points at it or is in it. */
const quiet =
  "text-ellipsis rounded-lg border-transparent transition-none bg-transparent px-2 hover:bg-muted dark:bg-transparent dark:hover:bg-muted";
const quietSelect =
  "[&>select]:rounded-lg [&>select]:border-transparent [&>select]:bg-transparent [&>select]:pl-2 [&>select]:text-transparent [&>select]:hover:bg-muted dark:[&>select]:bg-transparent dark:[&>select]:hover:bg-muted pointer-fine:[&>svg]:opacity-0 pointer-fine:hover:[&>svg]:opacity-100 focus-within:[&>svg]:opacity-100";
/** What is typed only looks like the value once it is finished. */
const quietUntilFocus =
  "peer not-focus:text-transparent not-focus:placeholder:text-transparent pointer-fine:not-hover:not-focus:[&::-webkit-calendar-picker-indicator]:opacity-0";

const isSelect = ({ kind }: Field) => kind === "choice" || kind === "actor" || kind === "link";
const isTyped = ({ kind }: Field) => ["day", "moment", "money", "number"].includes(kind);

interface QuietInputProps {
  entity: LocalEntity;
  field: Field;
  /** Without it, the input is called like the field. */
  id?: string;
}

/** An input that shows its value the way overviews do, for example with the face of a person. */
export function QuietInput({ entity, field, id }: QuietInputProps) {
  const { isValid, ...input } = useField(entity, field);
  const isCovered = isValid && (isSelect(field) || isTyped(field));
  return (
    <div className="relative">
      <AnyInput
        type={entity.type}
        field={field}
        current={entity.data[field.name as keyof typeof entity.data]}
        id={id}
        aria-label={id ? undefined : field.label}
        className={isSelect(field) ? quietSelect : cn(quiet, isCovered && quietUntilFocus)}
        style={useOutline(entity.id, field.name)}
        placeholder="Empty"
        aria-invalid={!isValid}
        {...input}
      />
      {isCovered && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-[calc(--spacing(2)+1px)] flex items-center text-base md:text-sm",
            // Room for the arrow or the calendar.
            field.kind === "money" || field.kind === "number" ? "right-2" : "right-7",
            isTyped(field) && "peer-focus:hidden",
          )}
        >
          <span className="truncate">
            <Plain
              entity={entity}
              field={field}
              value={fromInput(field, input.value)}
              empty="Empty"
            />
          </span>
        </span>
      )}
    </div>
  );
}
