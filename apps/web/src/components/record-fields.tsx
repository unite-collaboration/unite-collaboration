import type { EntityType, UpdateData } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { ArrowUpRightIcon, SmilePlusIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useIsOthers } from "@/hooks/use-automations";
import { useClient, useEntity, useList } from "@/hooks/use-sync";
import {
  type Field as AnyField,
  fieldOf,
  fieldsOf,
  isTitle,
  isUseful,
  labelFor,
  titleFieldOf,
} from "@/lib/fields";
import { isLocked } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { tasksInside } from "@/lib/subtasks";
import { cn } from "@/lib/utils";
import { EmojiPicker } from "./emoji-picker";
import { FieldInput } from "./field-input";
import { LinkButton } from "./link-button";
import { LongLine } from "./long-line";
import { Mark } from "./presence";
import { QuietInput } from "./quiet-input";
import { emojiOf, RecordBadge } from "./record-badge";
import { Value } from "./value";

const readField = (entity: LocalEntity, name: string) =>
  (entity.data as unknown as Record<string, unknown>)[name];

/** A file may be shown in the text of what it belongs to, so it stays there. */
const isSettled = (entity: LocalEntity, { name }: AnyField) =>
  entity.type === "file" && name === "targetId" && Boolean(readField(entity, name));

/** What has subtasks cannot become one. */
const isPossible = (client: SyncClient, { id, type }: LocalEntity, { name }: AnyField) =>
  type !== "task" || name !== "parentId" || !tasksInside(client, id).length;

/** What a document is inside of is above its title, and is changed in the outline or with its menu. */
const isAbove = ({ type }: LocalEntity, { name }: AnyField) =>
  type === "document" && name === "parentId";

/** Everything short there is to say about a record, one below the other. With `names`, only some of it. */
export function RecordFields({ entity, names }: { entity: LocalEntity; names?: string[] }) {
  const client = useClient();
  useList("task");
  const fields = fieldsOf(entity.type).filter(
    (field) =>
      !isTitle(field) &&
      !isAbove(entity, field) &&
      (!names || names.includes(field.name)) &&
      field.kind !== "long text" &&
      isUseful(field, entity.data) &&
      isPossible(client, entity, field),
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

/** Where it is narrow, or text is large, a value is below its name. */
const BELOW =
  "@max-[16rem]/field-group:flex-col @max-[16rem]/field-group:items-stretch @max-[16rem]/field-group:gap-0";

function Property({ entity, field }: { entity: LocalEntity; field: AnyField }) {
  const id = useId();
  const target = useEntity(isSettled(entity, field) ? String(readField(entity, field.name)) : "");
  const isOthers = useIsOthers(entity);
  if (isOthers || isLocked(entity, field.name)) {
    return (
      <div className={cn("flex min-h-9 items-center gap-3 text-sm", BELOW)}>
        <span className="w-34 @md:w-44 shrink-0 text-muted-foreground">{field.label}</span>
        <span className="wrap-anywhere min-w-0 px-2">
          <Value entity={entity} field={field} empty="–" />
        </span>
      </div>
    );
  }
  if (target) {
    return (
      <div className={cn("flex min-h-9 items-center gap-3 text-sm", BELOW)}>
        <span className="w-34 @md:w-44 shrink-0 text-muted-foreground">
          {labelFor(field, entity.data)}
        </span>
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
    <Field orientation="horizontal" className={cn(BELOW, "*:data-[slot=field-label]:flex-none")}>
      <FieldLabel htmlFor={id} className="w-34 @md:w-44 font-normal text-muted-foreground">
        {labelFor(field, entity.data)}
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
  // A category has no page of its own.
  if (target?.type === "category") return null;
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
  const field = titleFieldOf(entity.type);
  const isOthers = useIsOthers(entity);
  if (!field) return null;
  if (isOthers || isLocked(entity, field.name)) {
    return (
      <h1 className="wrap-anywhere py-1 font-semibold text-2xl tracking-tight">
        {titleOf(entity)}
      </h1>
    );
  }
  return (
    <div className="flex items-start gap-1.5">
      <IconField entity={entity} />
      <LongLine
        entity={entity}
        field={field}
        className="min-h-0 px-0 py-1 font-semibold text-2xl tracking-tight focus-visible:border-transparent focus-visible:ring-0 md:text-2xl"
      />
    </div>
  );
}

/** The emoji in front of the title, for what can have one. */
function IconField({ entity }: { entity: LocalEntity }) {
  const client = useClient();
  if (!("icon" in entity.data)) return null;
  const emoji = emojiOf(entity);
  const change = (icon: string) =>
    void client.update(entity.type, entity.id, { icon } as UpdateData<EntityType>);
  return (
    <EmojiPicker
      value={emoji}
      onChange={change}
      isOptional
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          className="mt-1 shrink-0 text-2xl"
          aria-label={emoji ? t("Change the emoji") : t("Add an emoji")}
          title={emoji ? t("Change the emoji") : t("Add an emoji")}
        />
      }
    >
      {emoji || <SmilePlusIcon className="text-muted-foreground/60" />}
    </EmojiPicker>
  );
}

interface LongFieldProps {
  entity: LocalEntity;
  name: string;
  placeholder?: string;
}

/** Something that takes a few sentences, such as where an opportunity stands. */
export function LongField({
  entity,
  name,
  placeholder = t("Write something down"),
}: LongFieldProps) {
  const id = useId();
  const field = fieldOf(entity.type, name);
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
          placeholder={placeholder}
          className="rounded-xl border-transparent bg-transparent py-1 leading-relaxed hover:bg-muted/50 focus-visible:border-transparent focus-visible:bg-muted/50 focus-visible:ring-0 dark:bg-transparent"
        />
        <Mark id={entity.id} field={field.name} />
      </div>
    </Field>
  );
}
