import { displayName, entityDefinitions } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { type Field, fieldOf, fieldsOf } from "./fields";
import { titleOf } from "./links";
import { useOutline, Visitors } from "./presence";
import { useField } from "./use-field";
import { useActors, useSync } from "./use-sync";

/** All fields of an entity, except those named in `without`. */
export function Fields({ entity, without = [] }: { entity: LocalEntity; without?: string[] }) {
  return fieldsOf(entity.type)
    .filter(({ name }) => !without.includes(name))
    .map(({ name }) => <LabeledField key={name} entity={entity} name={name} />);
}

export function LabeledField({ entity, name }: { entity: LocalEntity; name: string }) {
  const id = useId();
  const field = fieldOf(entity.type, name);
  if (!field) return null;
  return (
    <div className="grid content-start gap-1 text-sm">
      <div className="flex min-h-5 gap-2">
        <Label htmlFor={id}>{field.label}</Label>
        <Visitors id={entity.id} field={name} />
      </div>
      <FieldInput id={id} entity={entity} field={field} />
    </div>
  );
}

interface FieldInputProps {
  entity: LocalEntity;
  field: Field;
  id?: string;
}

const inputTypes = { day: "date", moment: "datetime-local" } as const;

/** Just the input. Fits into a form as well as into the cell of a table. */
export function FieldInput({ entity, field, id }: FieldInputProps) {
  const { isValid, ...input } = useField(entity, field);
  const style = useOutline(entity.id, field.name);
  const props = {
    ...input,
    id,
    style,
    "aria-invalid": !isValid,
    "aria-label": id ? undefined : field.label,
  };
  switch (field.kind) {
    case "choice":
    case "actor":
    case "link":
      return (
        <NativeSelect className="w-full" {...props}>
          {!field.required && <NativeSelectOption value="">None</NativeSelectOption>}
          <Options field={field} />
        </NativeSelect>
      );
    case "long text":
      return <Textarea rows={3} maxLength={100_000} {...props} />;
    case "number":
    case "money":
      return <Input inputMode="decimal" {...props} />;
    case "text":
      return <Input maxLength={maxLengthOf(entity, field)} {...props} />;
    default:
      return <Input type={inputTypes[field.kind]} {...props} />;
  }
}

function maxLengthOf({ type }: LocalEntity, { name }: Field) {
  const shape = entityDefinitions[type].create.shape as Record<string, { maxLength?: number }>;
  return shape[name]?.maxLength ?? 500;
}

function Options({ field }: { field: Field }) {
  if (field.kind === "actor") return <ActorOptions />;
  if (field.kind === "link") return <LinkOptions types={field.to} />;
  if (field.kind !== "choice") return null;
  return field.options.map((option) => (
    <NativeSelectOption key={option}>{option}</NativeSelectOption>
  ));
}

export function ActorOptions() {
  const actors = useActors();
  return actors
    .filter(({ disabled }) => !disabled)
    .map((actor) => (
      <NativeSelectOption key={actor.id} value={actor.id}>
        {displayName(actor, actors)}
      </NativeSelectOption>
    ));
}

export function LinkOptions({ types }: { types: readonly LocalEntity["type"][] }) {
  const client = useSync();
  return types
    .flatMap((type): readonly LocalEntity[] => client.list(type))
    .map((entity) => ({ id: entity.id, title: titleOf(entity) }))
    .sort((a, b) => a.title.localeCompare(b.title))
    .map(({ id, title }) => (
      <NativeSelectOption key={id} value={id}>
        {title}
      </NativeSelectOption>
    ));
}
