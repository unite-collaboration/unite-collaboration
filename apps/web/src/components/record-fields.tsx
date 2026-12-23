import type { LocalEntity } from "@unite/sync";
import { ArrowUpRightIcon } from "lucide-react";
import { useId } from "react";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useEntity } from "@/hooks/use-sync";
import { type Field as AnyField, fieldOf, fieldsOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { FieldInput } from "./field-input";
import { LinkButton } from "./link-button";
import { LongLine } from "./long-line";
import { Mark } from "./presence";
import { QuietInput } from "./quiet-input";
import { RecordBadge } from "./record-badge";

const readField = (entity: LocalEntity, name: string) =>
  (entity.data as unknown as Record<string, unknown>)[name];

const isTitle = ({ name }: AnyField) => name === "title" || name === "name";

/** A file may be shown in the text of what it belongs to, so it stays there. */
const isSettled = (entity: LocalEntity, { name }: AnyField) =>
  entity.type === "file" && name === "targetId" && Boolean(readField(entity, name));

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
    <div className="@container w-full">
      <FieldGroup className="gap-1">
        {fields.map((field) => (
          <Property key={field.name} entity={entity} field={field} />
        ))}
      </FieldGroup>
    </div>
  );
}

function Property({ entity, field }: { entity: LocalEntity; field: AnyField }) {
  const id = useId();
  const target = useEntity(isSettled(entity, field) ? String(readField(entity, field.name)) : "");
  if (target) {
    return (
      <div className="flex min-h-9 items-center gap-3 text-sm">
        <span className="w-26 @md:w-44 shrink-0 text-muted-foreground">{field.label}</span>
        <a
          href={hrefOf(target)}
          data-record={target.id}
          className="flex min-w-0 rounded-full px-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <RecordBadge entity={target} className="hover:bg-muted" />
        </a>
      </div>
    );
  }
  return (
    <Field orientation="horizontal" className="*:data-[slot=field-label]:flex-none">
      <FieldLabel htmlFor={id} className="w-26 @md:w-44 font-normal text-muted-foreground">
        {field.label}
      </FieldLabel>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="min-w-0 flex-1">
          <QuietInput id={id} entity={entity} field={field} />
        </div>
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
      aria-label={t("Open {title}", { title: target ? titleOf(target) : String(value) })}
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
  if (!field) return null;
  return (
    <LongLine
      entity={entity}
      field={field}
      className="min-h-0 px-0 py-1 font-semibold text-2xl tracking-tight focus-visible:border-transparent focus-visible:ring-0 md:text-2xl"
    />
  );
}

/** What a file is about. Everything else has a text of its own. */
export function DescriptionField({ entity }: { entity: LocalEntity }) {
  const id = useId();
  const field = fieldOf(entity.type, "description");
  if (!field) return null;
  return (
    <Field>
      <FieldLabel htmlFor={id} className="text-muted-foreground">
        {field.label}
      </FieldLabel>
      {/* The text starts where the title does. */}
      <div className="relative -mx-3 w-auto!">
        <FieldInput
          id={id}
          entity={entity}
          field={field}
          placeholder={t("Write something down")}
          className="rounded-xl border-transparent bg-transparent py-1 leading-relaxed hover:bg-muted/50 focus-visible:border-transparent focus-visible:bg-muted/50 focus-visible:ring-0 dark:bg-transparent"
        />
        <Mark id={entity.id} field={field.name} />
      </div>
    </Field>
  );
}
