import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import type { Field } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { readField } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { FieldInput } from "./field-input";
import { Mark } from "./presence";
import { Plain } from "./value";

interface StepCellProps {
  entity: LocalEntity;
  /** Its status or stage. */
  field: Field;
  /** While somebody chooses, everything around it can stay where it is. */
  onStart?: () => void;
  onFinish?: () => void;
}

/**
 * Becomes a list to choose from when it is clicked, so that a long table is not full of them. It lies on top
 * of the value, which keeps its place, so that nothing around it moves.
 */
export function StepCell({ entity, field, onStart, onFinish }: StepCellProps) {
  const [isEditing, setEditing] = useState(false);
  const start = () => {
    onStart?.();
    setEditing(true);
  };
  const end = () => {
    onFinish?.();
    setEditing(false);
  };

  return (
    <div className="relative -mx-2">
      <button
        type="button"
        onClick={start}
        className={cn(
          "block h-9 w-full cursor-pointer truncate rounded-lg px-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 @max-lg:h-8",
          isEditing && "invisible",
        )}
      >
        <span className="sr-only">
          {t("Edit {field} of {title}", { field: field.label, title: titleOf(entity) })}:{" "}
        </span>
        <Plain entity={entity} field={field} value={readField(entity, field)} />
      </button>
      <Mark id={entity.id} field={field.name} />
      {isEditing && (
        // Where cells are only as wide as their value, there has to be room to choose.
        <div className="absolute inset-y-0 left-0 z-10 w-full rounded-lg bg-background @max-lg:w-max @max-lg:min-w-36">
          <FieldInput
            entity={entity}
            field={field}
            onDone={end}
            defaultOpen
            // One less, because of the edge.
            className="h-full w-full rounded-lg px-[7px] text-sm md:text-sm"
          />
        </div>
      )}
    </div>
  );
}
