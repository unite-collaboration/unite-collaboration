import type { LocalEntity } from "@unite/sync";
import { ArrowUpRightIcon } from "lucide-react";
import { useId } from "react";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useField } from "@/hooks/use-field";
import { useEntity } from "@/hooks/use-sync";
import { type Field as AnyField, fieldOf, fieldsOf } from "@/lib/fields";
import { hrefOf, titleOf } from "@/lib/links";
import { Ago } from "./ago";
import { FieldInput } from "./field-input";
import { LinkButton } from "./link-button";
import { useOutline, Visitors } from "./presence";
import { QuietInput } from "./quiet-input";
import { PersonOf } from "./value";

const readField = (entity: LocalEntity, name: string) =>
  (entity.data as unknown as Record<string, unknown>)[name];

const isTitle = ({ name }: AnyField) => name === "title" || name === "name";

/** Everything short there is to say about a record, one below the other. */
export function RecordFields({ entity }: { entity: LocalEntity }) {
  const fields = fieldsOf(entity.type).filter(
    (field) =>
      !isTitle(field) &&
      field.kind !== "long text" &&
      // Follows the status by itself.
      (field.name !== "closedAt" || readField(entity, field.name)),
  );
  return (
    <div className="@container flex w-full flex-col gap-4">
      <FieldGroup className="gap-1">
        {fields.map((field) => (
          <Property key={field.name} entity={entity} field={field} />
        ))}
      </FieldGroup>
      <p className="flex items-center gap-2 border-t pt-4 text-muted-foreground text-xs">
        <PersonOf id={entity.updatedBy} />
        <span>
          Edited <Ago at={entity.updatedAt} />
        </span>
      </p>
    </div>
  );
}

function Property({ entity, field }: { entity: LocalEntity; field: AnyField }) {
  const id = useId();
  return (
    <Field orientation="horizontal" className="*:data-[slot=field-label]:flex-none">
      <FieldLabel htmlFor={id} className="w-20 @md:w-44 font-normal text-muted-foreground">
        {field.label}
      </FieldLabel>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="min-w-0 flex-1">
          <QuietInput id={id} entity={entity} field={field} />
        </div>
        <Visitors id={entity.id} field={field.name} />
        <Follow field={field} value={readField(entity, field.name)} />
      </div>
    </Field>
  );
}

/** Leads to where a value points: another record, a website, an address to write to or call. */
function Follow({ field, value }: { field: AnyField; value: unknown }) {
  const target = useEntity(field.kind === "link" ? String(value ?? "") : undefined);
  const href = target ? hrefOf(target) : addressOf(field, value);
  if (!href) return null;
  const isOutside = field.name === "website";
  return (
    <LinkButton
      variant="ghost"
      size="icon-sm"
      aria-label={`Open ${target ? titleOf(target) : String(value)}`}
      href={href}
      {...(isOutside && { target: "_blank", rel: "noreferrer" })}
    >
      <ArrowUpRightIcon />
    </LinkButton>
  );
}

function addressOf({ name }: AnyField, value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  if (name === "email") return `mailto:${value.trim()}`;
  if (name === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  // Anybody can write anything here, so nothing but websites may be opened.
  if (name === "website") return `https://${value.trim().replace(/^https?:\/\//i, "")}`;
  return undefined;
}

/** The title of a record, written right where it stands. */
export function TitleField({ entity }: { entity: LocalEntity }) {
  const field = fieldsOf(entity.type).find(isTitle);
  return field ? <Title entity={entity} field={field} /> : null;
}

function Title({ entity, field }: { entity: LocalEntity; field: AnyField }) {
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
      // One line that may be long: it wraps, but has no paragraphs.
      onChange={(event) => onChange({ target: { value: event.target.value.replace(/\n/g, " ") } })}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      className="min-h-0 resize-none rounded-lg border-transparent bg-transparent px-0 py-1 font-semibold text-2xl tracking-tight focus-visible:border-transparent focus-visible:ring-0 md:text-2xl"
    />
  );
}

/** What somebody wants to remember, for records that have no text of their own. */
export function NotesField({ entity }: { entity: LocalEntity }) {
  const id = useId();
  const field = fieldOf(entity.type, entity.type === "file" ? "description" : "notes");
  if (!field) return null;
  return (
    <Field>
      <FieldLabel htmlFor={id} className="text-muted-foreground">
        {field.label}
        <Visitors id={entity.id} field={field.name} />
      </FieldLabel>
      <FieldInput
        id={id}
        entity={entity}
        field={field}
        placeholder="Write something down"
        // The text starts where the title does.
        className="-mx-3 w-auto! rounded-xl border-transparent bg-transparent py-1 leading-relaxed hover:bg-muted/50 focus-visible:border-transparent focus-visible:bg-muted/50 focus-visible:ring-0 dark:bg-transparent"
      />
    </Field>
  );
}
