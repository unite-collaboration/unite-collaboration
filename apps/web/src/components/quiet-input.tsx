import type { LocalEntity } from "@unite/sync";
import { useField } from "@/hooks/use-field";
import { type Field, fromInput } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AnyInput } from "./field-input";
import { isPicked } from "./picker";
import { Mark } from "./presence";
import { Plain } from "./value";

/** Looks like text until somebody points at it or is in it. */
const quiet =
  "text-ellipsis rounded-lg border-transparent transition-none bg-transparent px-2 hover:bg-muted dark:bg-transparent dark:hover:bg-muted";
/** What is typed only looks like the value once it is finished. */
const quietUntilFocus =
  "peer not-focus:text-transparent not-focus:placeholder:text-transparent pointer-fine:not-hover:not-focus:[&::-webkit-calendar-picker-indicator]:opacity-0";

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
  const isCovered = isValid && isTyped(field);
  return (
    <div className="relative">
      <AnyInput
        type={entity.type}
        field={field}
        exceptId={entity.id}
        quiet
        id={id}
        aria-label={id ? undefined : field.label}
        className={cn(!isPicked(field) && quiet, isCovered && quietUntilFocus)}
        placeholder={t("Empty")}
        aria-invalid={!isValid}
        {...input}
      />
      <Mark id={entity.id} field={field.name} />
      {isCovered && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-[calc(--spacing(2)+1px)] flex items-center text-base md:text-sm",
            // Room for the arrow or the calendar.
            field.kind === "money" || field.kind === "number" ? "right-2" : "right-7",
            "peer-focus:hidden",
          )}
        >
          <span className="truncate">
            <Plain
              entity={entity}
              field={field}
              value={fromInput(field, input.value)}
              empty={t("Empty")}
            />
          </span>
        </span>
      )}
    </div>
  );
}
