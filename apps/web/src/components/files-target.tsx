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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { type Field as AnyField, fieldOf } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { Picker } from "./picker";

interface FilesTargetProps {
  files: readonly File[];
  onAdd: (files: readonly File[], targetId: string | undefined) => void;
  onClose: () => void;
}

/** Files that are sent in a message belong to it from the beginning. Nobody would look for one here. */
function targetField(): AnyField | undefined {
  const field = fieldOf("file", "targetId");
  return field?.kind === "link"
    ? { ...field, to: field.to.filter((type) => type !== "message") }
    : undefined;
}

/** Asks what files belong to before they are added: later, people look for a contract at its project. */
export function FilesTarget({ files, onAdd, onClose }: FilesTargetProps) {
  const [targetId, setTargetId] = useState("");
  const field = targetField();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAdd(files, targetId || undefined);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-6">
          <DialogHeader>
            <DialogTitle>
              {n(
                files.length,
                "What does this file belong to?",
                "What do these {n} files belong to?",
              )}
            </DialogTitle>
            <DialogDescription className="wrap-anywhere line-clamp-3">
              {files.map(({ name }) => name).join(", ")}
            </DialogDescription>
          </DialogHeader>
          {field && (
            <Field>
              <FieldLabel htmlFor="files-target">{field.label}</FieldLabel>
              <Picker
                id="files-target"
                field={field}
                value={targetId}
                onChange={({ target }) => setTargetId(target.value)}
              />
              <FieldDescription>
                {t("It is then on the page of that, too. You can also leave it empty.")}
              </FieldDescription>
            </Field>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("Cancel")}</DialogClose>
            <Button type="submit">{t("Add")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
