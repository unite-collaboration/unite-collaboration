import type { CreateData, EntityType } from "@unite/contracts";
import { PlusIcon } from "lucide-react";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useClient } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { fieldOf, fieldsOf, fromInput } from "@/lib/fields";
import { hrefOf, typeNames } from "@/lib/links";
import { AnyInput } from "./field-input";

/** What is worth asking for right away. Everything else can follow on the page of the record. */
const asked: Partial<Record<EntityType, string[]>> = {
  task: ["assigneeId", "dueOn"],
  meeting: ["startsAt"],
  contact: ["companyId"],
  opportunity: ["companyId"],
  proposal: ["companyId"],
  payment: ["direction", "amount", "dueOn"],
  recurring_payment: ["direction", "amount", "rhythm", "startsOn"],
};

const suggested = (type: EntityType): Record<string, string> => {
  if (type === "payment") return { direction: "in", dueOn: today() };
  if (type !== "recurring_payment") return {};
  return { direction: "out", rhythm: "monthly", startsOn: today() };
};

interface CreateDialogProps {
  type: EntityType;
  /** What the new record already knows, for example the company it was added to. */
  preset?: Record<string, unknown> | undefined;
  /** What is in the fields to begin with. */
  suggest?: Record<string, string>;
  title?: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The one way to make something new: say what it is called, and go on from there. */
export function CreateDialog({
  type,
  open,
  onOpenChange,
  preset,
  suggest,
  title = `New ${typeNames[type].toLowerCase()}`,
  description,
}: CreateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <CreateForm
          type={type}
          preset={preset}
          suggest={suggest}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface CreateFormProps extends Pick<CreateDialogProps, "type" | "preset"> {
  suggest: Record<string, string> | undefined;
  onDone: () => void;
}

function CreateForm({ type, preset = {}, suggest, onDone }: CreateFormProps) {
  const client = useClient();
  const [values, setValues] = useState(() => ({ ...suggested(type), ...suggest }));
  const [isChecked, setIsChecked] = useState(false);
  const title = fieldsOf(type).find(({ name }) => name === "title" || name === "name");
  const others = (asked[type] ?? []).filter((name) => !(name in preset));
  const fields = [
    ...(title && !(title.name in preset) ? [title] : []),
    ...others.flatMap((name) => fieldOf(type, name) ?? []),
  ];

  async function create(event: FormEvent) {
    event.preventDefault();
    const entries = fields.map((field) => [field.name, fromInput(field, values[field.name] ?? "")]);
    if (entries.some(([, value]) => value === undefined)) {
      setIsChecked(true);
      return;
    }
    const known = entries.filter(([, value]) => value !== null && value !== "");
    const data = { ...preset, ...Object.fromEntries(known) } as CreateData<EntityType>;
    const id = await client.create(type, data);
    onDone();
    location.hash = hrefOf({ type, id });
  }

  return (
    <form onSubmit={create} className="contents" noValidate>
      <FieldGroup>
        {fields.map((field) => {
          const value = values[field.name] ?? "";
          const isWrong = isChecked && fromInput(field, value) === undefined;
          const id = `new-${field.name}`;
          return (
            <Field key={field.name} data-invalid={isWrong || undefined}>
              <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
              <AnyInput
                id={id}
                type={type}
                field={field}
                value={value}
                aria-invalid={isWrong}
                onChange={({ target }) => {
                  const next = target.value;
                  setValues((current) => ({ ...current, [field.name]: next }));
                }}
              />
            </Field>
          );
        })}
      </FieldGroup>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit">Create</Button>
      </DialogFooter>
    </form>
  );
}

/** Always at the top right of a list. */
export function CreateButton({ type, preset }: Pick<CreateDialogProps, "type" | "preset">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        {/* On a phone, the title of the page needs the room. */}
        <span>
          New<span className="max-sm:sr-only"> {typeNames[type].toLowerCase()}</span>
        </span>
      </Button>
      <CreateDialog type={type} preset={preset} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** At the end of a column of a board. */
export function AddToColumn({
  type,
  preset,
  column,
}: Pick<CreateDialogProps, "type" | "preset"> & { column: string }) {
  const [open, setOpen] = useState(false);
  const name = typeNames[type].toLowerCase();
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Add ${name} to ${column}`}
        className="justify-start self-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <PlusIcon data-icon="inline-start" />
        Add {name}
      </Button>
      <CreateDialog type={type} preset={preset} open={open} onOpenChange={setOpen} />
    </>
  );
}
