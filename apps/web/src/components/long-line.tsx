import type { LocalEntity } from "@unite/sync";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import type { Field } from "@/lib/fields";
import { cn } from "@/lib/utils";
import { useOutline } from "./presence";

interface LongLineProps {
  entity: LocalEntity;
  field: Field;
  className?: string;
}

/** For a title. It is one line that may be long: it wraps, but has no paragraphs. */
export function LongLine({ entity, field, className }: LongLineProps) {
  const { isValid, onChange, ...input } = useField(entity, field);
  return (
    <Textarea
      {...input}
      rows={1}
      maxLength={500}
      aria-label={field.label}
      aria-invalid={!isValid}
      placeholder="Untitled"
      style={useOutline(entity.id, field.name)}
      onChange={(event) => onChange({ target: { value: event.target.value.replace(/\n/g, " ") } })}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      className={cn("resize-none rounded-lg border-transparent bg-transparent", className)}
    />
  );
}
