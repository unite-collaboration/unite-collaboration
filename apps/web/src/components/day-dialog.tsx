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

export interface DayToChoose {
  entity: LocalEntity;
  field: Field;
}

/** Any day, for what the menu of a record does not offer right away. */
export function DayDialog({ entity, field, onClose }: DayToChoose & { onClose: () => void }) {
  const change = useChange();
  const [day, setDay] = useState(() =>
    toInput(field, (entity.data as unknown as Record<string, unknown>)[field.name]),
  );
  const value = fromInput(field, day);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value) return;
    void change(entity, { [field.name]: value });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{labelFor(field, entity.data)}</DialogTitle>
            <DialogDescription>{titleOf(entity)}</DialogDescription>
          </DialogHeader>
          <Input
            type="date"
            autoFocus
            aria-label={labelFor(field, entity.data)}
            value={day}
            onChange={({ target }) => setDay(target.value)}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("Cancel")}</DialogClose>
            <Button type="submit" disabled={!value}>
              {t("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
