import { type EntityType, entityDefinitions } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ComponentProps, CSSProperties } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import { type Field, fittingField } from "@/lib/fields";
import { cn } from "@/lib/utils";
import { Picker } from "./picker";
import { MonthDayInput, WeekdaysInput } from "./schedule-inputs";

interface FieldInputProps {
  entity: LocalEntity;
  field: Field;
  id?: string;
  className?: string;
  /** Opens a list to choose from right away. */
  defaultOpen?: boolean;
  /** Follows leaving the input. */
  onDone?: () => void;
  /** What is there as long as nothing is, where people can write. */
  placeholder?: string;
}

/** The input for a field of a record, saved while somebody types. Fits into a form and into a table. */
export function FieldInput(props: FieldInputProps) {
  const { entity, field, id, className, placeholder, defaultOpen, onDone } = props;
  const { isValid, onBlur, ...input } = useField(entity, field);
  return (
    <AnyInput
      type={entity.type}
      field={fittingField(field, entity.data)}
      exceptId={entity.id}
      id={id}
      className={className}
      placeholder={placeholder}
      aria-invalid={!isValid}
      aria-label={id ? undefined : field.label}
      {...(defaultOpen && { defaultOpen })}
      onBlur={() => {
        onBlur();
        onDone?.();
      }}
      {...input}
    />
  );
}

interface AnyInputProps
  extends Pick<
    ComponentProps<"input">,
    "id" | "className" | "placeholder" | "aria-invalid" | "aria-label" | "autoFocus"
  > {
  type: EntityType;
  field: Field;
  /** The record the field belongs to, if there is one already. */
  exceptId?: string;
  /** Whether a list to choose from has no frame, and whether it is open right away. */
  quiet?: boolean;
  defaultOpen?: boolean;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  style?: CSSProperties | undefined;
}

const inputTypes = { day: "date", moment: "datetime-local", clock: "time" } as const;

/** Written the way it is on an envelope. */
const severalLines = new Set(["address", "companyAddress", "invoiceFooter"]);

/** What a phone offers to type with. It corrects nothing where every letter counts. */
const exact = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;
const keyboards: Record<string, ComponentProps<typeof Input>> = {
  email: { inputMode: "email", ...exact },
  phone: { inputMode: "tel" },
  website: { inputMode: "url", ...exact },
};

/** The right kind of input for a field, whether the record exists already or not. */
export function AnyInput({
  type,
  field,
  exceptId,
  quiet,
  defaultOpen,
  placeholder,
  ...props
}: AnyInputProps) {
  switch (field.kind) {
    case "choice":
    case "choices":
    case "actor":
    case "link":
      return (
        <Picker
          field={field}
          type={type}
          exceptId={exceptId}
          {...props}
          {...(quiet && { quiet })}
          {...(defaultOpen && { defaultOpen })}
        />
      );
    case "flag": {
      const { id, value, onChange, onFocus, onBlur } = props;
      return (
        <span className="flex h-9 items-center px-2">
          <Checkbox
            id={id}
            aria-label={props["aria-label"]}
            checked={value === "true"}
            onFocus={onFocus}
            onBlur={onBlur}
            onCheckedChange={(checked) => onChange({ target: { value: checked ? "true" : "" } })}
          />
        </span>
      );
    }
    case "weekdays":
      return <WeekdaysInput {...props} />;
    case "day of month":
      return <MonthDayInput field={field} {...props} />;
    case "time":
      return <Input inputMode="numeric" autoComplete="off" placeholder="16:45" {...props} />;
    case "times":
      return <Input autoComplete="off" placeholder="16:45, 1:02:03" {...props} />;
    case "long text":
      return (
        <Textarea
          rows={4}
          maxLength={maxLengthOf(type, field)}
          placeholder={placeholder}
          {...props}
        />
      );
    case "number":
    case "money":
      return <Input inputMode="decimal" autoComplete="off" placeholder={placeholder} {...props} />;
    case "text":
      if (severalLines.has(field.name)) {
        return (
          <Textarea
            rows={1}
            maxLength={maxLengthOf(type, field)}
            autoComplete="off"
            placeholder={placeholder}
            {...props}
            className={cn("min-h-9 py-2 md:py-1.5", props.className)}
          />
        );
      }
      return (
        <Input
          {...keyboards[field.name]}
          maxLength={maxLengthOf(type, field)}
          autoComplete="off"
          placeholder={placeholder}
          {...props}
        />
      );
    default:
      return <Input type={inputTypes[field.kind]} {...props} />;
  }
}

export function maxLengthOf(type: EntityType, { name }: Field): number {
  const shape = entityDefinitions[type].update.shape as Record<string, unknown>;
  let schema = shape[name] as { maxLength?: number | null; unwrap?: () => never } | undefined;
  while (schema?.unwrap) schema = schema.unwrap();
  return schema?.maxLength ?? 500;
}
