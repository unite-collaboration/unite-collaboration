import {
  type Actor,
  type CategoryKind,
  canAssignTo,
  categoryKindOf,
  displayName,
  type EntityType,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type CSSProperties, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActors, useClient, useEntity } from "@/hooks/use-sync";
import { inOrder } from "@/lib/categories";
import type { Field } from "@/lib/fields";
import { language, locale, t } from "@/lib/i18n";
import { newNameOf, newNames, titleOf, typeNames } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Choice } from "./choice";
import { CreateDialog } from "./create-record";
import { Person } from "./presence";
import { RecordIcon } from "./record-badge";
import { Shown } from "./value";

/** Looks like text until somebody points at it. */
const quietStyle =
  "border-transparent bg-transparent px-2 font-normal hover:bg-muted aria-expanded:bg-muted dark:bg-transparent dark:hover:bg-muted pointer-fine:[&>svg:last-child]:opacity-0 pointer-fine:hover:[&>svg:last-child]:opacity-100 pointer-fine:aria-expanded:[&>svg:last-child]:opacity-100";

export interface PickerProps
  extends Pick<ComponentProps<"button">, "id" | "className" | "aria-invalid" | "aria-label"> {
  style?: CSSProperties | undefined;
  field: Field;
  /** What the field is of: money that comes in has other categories than money that goes out. */
  type?: EntityType | undefined;
  value: string;
  /** The record the field belongs to, which cannot be inside of itself. */
  exceptId?: string | undefined;
  /** Without a frame, for values that are read more often than changed. */
  quiet?: boolean;
  /** Opens it right away, when somebody has clicked already. */
  defaultOpen?: boolean;
  onChange: (event: { target: { value: string } }) => void;
  onFocus?: (() => void) | undefined;
  /** When nothing more will be chosen. */
  onBlur?: (() => void) | undefined;
}

/** Whether a field is chosen from a list instead of being typed. */
export const isPicked = ({ kind }: Field) =>
  kind === "choice" || kind === "choices" || kind === "actor" || kind === "link";

/** For every field that is chosen from a list: one or several of a few options, a person, or another record. */
export const Picker = (props: PickerProps) =>
  "options" in props.field ? <OptionPicker {...props} /> : <RecordPicker {...props} />;

/** A field for several types does not say by its name what can be chosen. */
const EXAMPLES = 3;
const emptyText = (field: Field) =>
  field.kind === "link" && field.to.length > 1
    ? `${field.to
        .slice(0, EXAMPLES)
        .map((type) => typeNames[type])
        .join(", ")}${field.to.length > EXAMPLES ? " …" : ""}`
    : (field.none ?? t("Empty"));

function Chosen({ field, value }: Pick<PickerProps, "field" | "value">) {
  const linked = useEntity(field.kind === "link" ? value : "");
  // What is in the trash is as good as empty.
  return value && (linked || field.kind !== "link") ? (
    <span className={cn("min-w-0", field.kind !== "choices" && "truncate")}>
      <Shown field={field} value={value} />
    </span>
  ) : (
    <span className="min-w-0 truncate text-muted-foreground">{emptyText(field)}</span>
  );
}

function OptionPicker(props: PickerProps) {
  const { field, type: _type, value, exceptId: _, quiet, defaultOpen, ...others } = props;
  const { onChange, onFocus, onBlur, className, ...rest } = others;
  if (!("options" in field)) return null;
  const isMultiple = field.kind === "choices";
  const chosen = value.split(",").filter(Boolean);
  return (
    <Select
      multiple={isMultiple}
      value={isMultiple ? chosen : value || null}
      {...(defaultOpen && { defaultOpen })}
      onValueChange={(next) => onChange({ target: { value: String(next ?? "") } })}
      onOpenChange={(open) => (open ? onFocus?.() : onBlur?.())}
    >
      <SelectTrigger
        className={cn(
          "w-full",
          quiet && quietStyle,
          // Several of them can need more than one line.
          isMultiple &&
            "data-[size=default]:h-auto data-[size=default]:min-h-9 *:data-[slot=select-value]:line-clamp-none",
          className,
        )}
        {...rest}
      >
        <SelectValue>{() => <Chosen field={field} value={value} />}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {!field.required && !isMultiple && (
            <SelectItem value={null}>
              <span className="text-muted-foreground">{field.none ?? t("None")}</span>
            </SelectItem>
          )}
          {field.options.map((option) => (
            <SelectItem key={option} value={option}>
              <Choice field={field.name} option={option} />
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

interface Option {
  value: string;
  label: string;
  kind: "none" | "actor" | "record" | "new";
  type?: EntityType;
  actor?: Actor;
  entity?: LocalEntity;
  /** Only if there are several types to choose from. */
  typeName?: string;
}

/** More are found by typing. */
const LIMIT = 100;
/** With more types, it would not be clear what to make. */
const MAX_NEW = 2;

/** Everyone or everything a field can point to. */
function useOptions({ field, type, value, exceptId }: PickerProps, isOpen: boolean): Option[] {
  const client = useClient();
  const actors = useActors();
  return useMemo(() => {
    if (!isOpen) return [];
    const none: Option[] = field.required ? [] : [{ value: "", label: t("None"), kind: "none" }];
    if (field.kind === "actor") {
      const me = rememberedActor();
      const canHave = (actor: Actor) =>
        field.name !== "assigneeId" || (!!me && canAssignTo(actor, me));
      const people = actors
        .filter((actor) => actor.id === value || (!actor.disabled && canHave(actor)))
        .map(
          (actor): Option => ({
            value: actor.id,
            label: displayName(actor, actors, language),
            kind: "actor",
            actor,
          }),
        );
      return [...none, ...people];
    }
    if (field.kind !== "link") return none;
    const kind = field.name === "categoryId" && type && categoryKindOf(type);
    if (kind) {
      const categories = inOrder(client.list("category"), kind).map(
        (entity): Option => ({
          value: entity.id,
          label: titleOf(entity),
          kind: "record",
          entity: entity as LocalEntity,
        }),
      );
      const made: Option = {
        value: "new:category",
        label: t("New category"),
        kind: "new",
        type: "category",
      };
      return [...none, ...categories, made];
    }
    const records = field.to
      .flatMap((type): readonly LocalEntity[] => client.list(type))
      .filter((entity) => field.name !== "parentId" || canContain(entity, exceptId))
      .filter((entity) => canPrint(entity, field.name))
      .map(
        (entity): Option => ({
          value: entity.id,
          label: titleOf(entity) || t("Untitled"),
          kind: "record",
          entity,
          ...(field.to.length > 1 && { typeName: typeNames[entity.type] }),
        }),
      )
      .sort((a, b) => a.label.localeCompare(b.label, locale));
    const creatable = field.to.length <= MAX_NEW ? field.to.filter((type) => type in newNames) : [];
    const made = creatable.map(
      (type): Option => ({ value: `new:${type}`, label: newNameOf(type), kind: "new", type }),
    );
    return [...none, ...records, ...made];
  }, [client, actors, field, type, value, exceptId, isOpen]);
}

/** The settings name a template for the invoices and one for the proposals, and only some can draw them. */
const canPrint = ({ data }: LocalEntity, name: string) =>
  !("prints" in data) || !name.endsWith("TemplateId") || name === `${data.prints}TemplateId`;

/** A subtask has no subtasks of its own. */
const canContain = ({ id, data }: LocalEntity, exceptId?: string) =>
  id !== exceptId && !("assigneeId" in data && data.parentId);

function RecordPicker(props: PickerProps) {
  const {
    field,
    type,
    value,
    exceptId,
    quiet,
    defaultOpen,
    onChange,
    onFocus,
    onBlur,
    className,
    ...rest
  } = props;
  const client = useClient();
  const [isOpen, setIsOpen] = useState(defaultOpen ?? false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState<{ type: EntityType; title: string }>();
  /** The list closes when something new is wanted, but this is not finished yet. */
  const goesOn = useRef(false);
  const options = useOptions(props, isOpen);
  const chosen = options.find((option) => option.value === value && value !== "") ?? null;

  const isCategory = field.name === "categoryId";
  /** Whoever finds nothing sees which ones there are, and makes a new one only on purpose. */
  const isUnknown =
    isCategory &&
    !!query.trim() &&
    !options.some((option) => option.kind === "record" && contains(option.label, query));

  const others = options.filter((option) => option.value !== "new:category");
  const made = options.filter((option) => option.value === "new:category");
  // Without a name, there is nothing to make. With one that is not there yet, it must not be hidden below all others.
  const items = !query.trim() ? others : isUnknown ? [...made, ...others] : options;

  /** All there is to say about it is its name, which somebody has just typed. */
  async function createCategory(kind: CategoryKind) {
    const title = query.trim();
    const same = options.find((option) => option.label.toLowerCase() === title.toLowerCase());
    const id = same?.value ?? (await client.create("category", { title, kind }));
    onChange({ target: { value: id } });
    onBlur?.();
  }

  function choose(option: Option | null) {
    const kind = type && categoryKindOf(type);
    if (option?.type === "category" && kind) return void createCategory(kind);
    if (option?.kind === "new" && option.type) {
      goesOn.current = true;
      setCreating({ type: option.type, title: query.trim() });
    } else onChange({ target: { value: option?.value ?? "" } });
  }

  return (
    <>
      <Combobox<Option>
        items={items}
        value={chosen}
        onValueChange={choose}
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (open) onFocus?.();
          else if (!goesOn.current) onBlur?.();
        }}
        onInputValueChange={setQuery}
        itemToStringLabel={(option) => option.label}
        isItemEqualToValue={(a, b) => a.value === b.value}
        filter={(option, text) =>
          option.kind === "new" ||
          (isUnknown && option.kind === "record") ||
          (option.kind === "none"
            ? !text
            : contains(`${option.label} ${option.actor?.name ?? option.typeName ?? ""}`, text))
        }
        limit={LIMIT}
        // Enter takes what was found, but never makes something new nobody has looked at.
        autoHighlight={!isUnknown}
      >
        <ComboboxTrigger
          render={
            <Button
              variant="outline"
              className={cn(
                "w-full justify-between px-3 font-normal",
                quiet && quietStyle,
                className,
              )}
            />
          }
          {...rest}
        >
          <Chosen field={field} value={value} />
        </ComboboxTrigger>
        <ComboboxContent className="min-w-64">
          <ComboboxInput
            showTrigger={false}
            onKeyDown={(event) => {
              const isMarked = event.currentTarget.getAttribute("aria-activedescendant");
              // The list stays open until somebody has chosen something in it.
              if (event.key !== "Enter" || !isUnknown || isMarked) return;
              event.preventDefault();
              event.preventBaseUIHandler();
            }}
            placeholder={isCategory ? t("Search or create") : t("Search")}
            aria-label={isCategory ? t("Search or create") : t("Search")}
          />
          <ComboboxEmpty>{t("Nothing found")}</ComboboxEmpty>
          <ComboboxList>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option}>
                <OptionLabel option={option} query={query.trim()} />
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {creating && (
        <CreateDialog
          type={creating.type}
          suggest={{ title: creating.title, name: creating.title, statement: creating.title }}
          open
          onCreated={(id) => onChange({ target: { value: id } })}
          onOpenChange={(open) => {
            if (open) return;
            goesOn.current = false;
            setCreating(undefined);
            onBlur?.();
          }}
        />
      )}
    </>
  );
}

const contains = (label: string, text: string) => {
  const title = label.toLowerCase();
  return text
    .toLowerCase()
    .split(/\s+/)
    .every((word) => title.includes(word));
};

function OptionLabel({ option, query }: { option: Option; query: string }) {
  const { kind, label, actor, entity, typeName } = option;
  if (kind === "none") return <span className="text-muted-foreground">{label}</span>;
  if (kind === "new") {
    return (
      <>
        <PlusIcon className="text-muted-foreground" />
        <span className="truncate">
          {query ? t("{label}: “{name}”", { label, name: query }) : label}
        </span>
      </>
    );
  }
  return (
    <>
      {actor && <Person actor={actor} />}
      {entity && <RecordIcon entity={entity} />}
      <span className="truncate">{label}</span>
      {typeName && (
        <span className="ml-auto shrink-0 pl-2 text-muted-foreground text-xs">{typeName}</span>
      )}
    </>
  );
}
