import { type EntityType, entityDefinitions } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ComponentProps, CSSProperties } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import type { Field } from "@/lib/fields";
import { Picker } from "./picker";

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
      field={field}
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
  /** Whether a list to choose from has no frame, and whether it is open right away. */
  quiet?: boolean;
  defaultOpen?: boolean;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  style?: CSSProperties | undefined;
}

const inputTypes = { day: "date", moment: "datetime-local" } as const;

/** The right kind of input for a field, whether the record exists already or not. */
export function AnyInput({
  type,
  field,
  quiet,
  defaultOpen,
  placeholder,
  ...props
}: AnyInputProps) {
  switch (field.kind) {
    case "choice":
    case "actor":
    case "link":
      return (
        <Picker
          field={field}
          {...props}
          {...(quiet && { quiet })}
          {...(defaultOpen && { defaultOpen })}
        />
      );
    case "long text":
      return <Textarea rows={4} maxLength={100_000} placeholder={placeholder} {...props} />;
    case "number":
    case "money":
      return <Input inputMode="decimal" autoComplete="off" placeholder={placeholder} {...props} />;
    case "text":
      return (
        <Input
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

function maxLengthOf(type: EntityType, { name }: Field) {
  const shape = entityDefinitions[type].create.shape as Record<string, { maxLength?: number }>;
  return shape[name]?.maxLength ?? 500;
}
