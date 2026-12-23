import type { LocalEntity } from "@unite/sync";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import type { Field } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { maxLengthOf } from "./field-input";
import { Mark } from "./presence";

interface LongLineProps {
  entity: LocalEntity;
  field: Field;
  className?: string;
}

/** For a title. It is one line that may be long: it wraps, but has no paragraphs. */
export function LongLine({ entity, field, className }: LongLineProps) {
  const { isValid, onChange, ...input } = useField(entity, field);
  return (
    <div className="relative w-full min-w-0">
      <Textarea
        {...input}
        rows={1}
        maxLength={maxLengthOf(entity.type, field)}
        aria-label={field.label}
        aria-invalid={!isValid}
        placeholder={t("Untitled")}
        onChange={(event) =>
          onChange({ target: { value: event.target.value.replace(/\n/g, " ") } })
        }
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
        className={cn("resize-none rounded-lg border-transparent bg-transparent", className)}
      />
      <Mark id={entity.id} field={field.name} />
    </div>
  );
}
