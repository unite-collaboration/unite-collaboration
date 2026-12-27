import type { LocalEntity } from "@unite/sync";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useChange } from "@/hooks/use-change";
import { type Field, fromInput, labelFor, toInput } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { Picker } from "./picker";

export interface ValueToChoose {
  entity: LocalEntity;
  field: Field;
}

/** Any day or any other record, for what the menu of a record does not offer right away. */
export function ValueDialog({ entity, field, onClose }: ValueToChoose & { onClose: () => void }) {
  const change = useChange();
  const [text, setText] = useState(() =>
    toInput(field, (entity.data as unknown as Record<string, unknown>)[field.name]),
  );
  const value = fromInput(field, text);
  const label = labelFor(field, entity.data);
  // Nothing is an answer as well: then it belongs to nothing.
  const isDone = field.kind === "link" || Boolean(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDone) return;
    void change(entity, { [field.name]: value ?? null });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>
              {field.kind === "link" ? t("Move {name}", { name: titleOf(entity) }) : label}
            </DialogTitle>
            <DialogDescription>{field.kind === "link" ? label : titleOf(entity)}</DialogDescription>
          </DialogHeader>
          {field.kind === "link" ? (
            <Picker
              field={field}
              value={text}
              exceptId={entity.id}
              aria-label={label}
              onChange={({ target }) => setText(target.value)}
            />
          ) : (
            <Input
              type="date"
              autoFocus
              aria-label={label}
              value={text}
              onChange={({ target }) => setText(target.value)}
            />
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("Cancel")}</DialogClose>
            <Button type="submit" disabled={!isDone}>
              {t("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
