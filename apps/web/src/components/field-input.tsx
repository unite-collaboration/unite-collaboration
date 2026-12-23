import {
  type Actor,
  canAssignTo,
  displayName,
  type EntityType,
  entityDefinitions,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ComponentProps, CSSProperties } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import { useActors, useSync } from "@/hooks/use-sync";
import { type Field, nameOfOption } from "@/lib/fields";
import { titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { useOutline } from "./presence";

interface FieldInputProps {
  entity: LocalEntity;
  field: Field;
  id?: string;
  className?: string;
  /** What is there as long as nothing is, where people can write. */
  placeholder?: string;
}

/** The input for a field of a record, saved while somebody types. Fits into a form and into a table. */
export function FieldInput({ entity, field, id, className, placeholder }: FieldInputProps) {
  const { isValid, ...input } = useField(entity, field);
  return (
    <AnyInput
      type={entity.type}
      field={field}
      current={entity.data[field.name as keyof typeof entity.data]}
      id={id}
      className={className}
      placeholder={placeholder}
      style={useOutline(entity.id, field.name)}
      aria-invalid={!isValid}
      aria-label={id ? undefined : field.label}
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
  /** What is stored, which must stay among the options. */
  current?: unknown;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  style?: CSSProperties | undefined;
}

const inputTypes = { day: "date", moment: "datetime-local" } as const;

/** The right kind of input for a field, whether the record exists already or not. */
export function AnyInput({ type, field, current, placeholder, ...props }: AnyInputProps) {
  switch (field.kind) {
    case "choice":
    case "actor":
    case "link":
      return (
        <NativeSelect {...props} className={`w-full ${props.className ?? ""}`}>
          {!field.required && <NativeSelectOption value="">None</NativeSelectOption>}
          <Options field={field} value={current} />
        </NativeSelect>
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

function Options({ field, value }: { field: Field; value: unknown }) {
  if (field.name === "assigneeId") return <AssigneeOptions value={value} />;
  if (field.kind === "actor") return <ActorOptions />;
  if (field.kind === "link") return <LinkOptions types={field.to} />;
  if (field.kind !== "choice") return null;
  return field.options.map((option) => (
    <NativeSelectOption key={option} value={option}>
      {nameOfOption(option)}
    </NativeSelectOption>
  ));
}

/** Whoever can get the task from this person, and whoever has it now. */
function AssigneeOptions({ value }: { value: unknown }) {
  const me = rememberedActor();
  return <ActorOptions which={(actor) => actor.id === value || (!!me && canAssignTo(actor, me))} />;
}

export function ActorOptions({ which = () => true }: { which?: (actor: Actor) => boolean }) {
  const actors = useActors();
  return actors
    .filter((actor) => !actor.disabled && which(actor))
    .map((actor) => (
      <NativeSelectOption key={actor.id} value={actor.id}>
        {displayName(actor, actors)}
      </NativeSelectOption>
    ));
}

export function LinkOptions({ types }: { types: readonly EntityType[] }) {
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
