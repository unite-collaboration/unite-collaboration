import { displayName } from "@unite/contracts";
import { type ReactNode, useState } from "react";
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
import { useActors, useList } from "@/hooks/use-sync";
import type { Field } from "@/lib/fields";
import { language, locale, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { ALL } from "@/lib/lists";
import { cn } from "@/lib/utils";
import { Choice } from "./choice";
import { FilterField } from "./filter-menu";
import { Person } from "./presence";
import { RecordBadge } from "./record-badge";

export interface FilterOption {
  value: string;
  label: string;
  /** What stands for it, if not only its name: the same badge or face as everywhere else. */
  look?: ReactNode;
}

interface FilterSelectProps {
  label: string;
  /** What it says as long as nothing is left out. */
  all: string;
  value: string;
  options: readonly FilterOption[];
  onChange: (value: string) => void;
  className?: string;
}

/** More than these, and people would rather type than look. */
const MAX_WITHOUT_SEARCH = 9;

const lookOf = ({ look, label }: FilterOption) => look ?? <span className="truncate">{label}</span>;

/** What a list is narrowed down to. The options look the way they do in the list. */
export const FilterSelect = (props: FilterSelectProps) => (
  <FilterField label={props.label}>
    {(id) =>
      props.options.length > MAX_WITHOUT_SEARCH ? (
        <Searched id={id} {...props} />
      ) : (
        <Listed id={id} {...props} />
      )
    }
  </FilterField>
);

function Listed({
  id,
  label,
  all,
  value,
  options,
  onChange,
  className,
}: FilterSelectProps & { id: string }) {
  const chosen = options.find((option) => option.value === value);
  return (
    <Select value={value || null} onValueChange={(next) => onChange(next ?? "")}>
      <SelectTrigger
        id={id}
        size="sm"
        aria-label={label}
        className={cn("min-w-0 max-w-56", chosen?.look && "pl-1.5", className)}
      >
        <SelectValue className="min-w-0">
          {() => (chosen ? lookOf(chosen) : <span className="truncate">{all}</span>)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} className="w-auto min-w-48">
        <SelectGroup>
          <SelectItem value={null}>{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {lookOf(option)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function Searched({
  id,
  label,
  all,
  value,
  options,
  onChange,
  className,
}: FilterSelectProps & { id: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const everything: FilterOption = { value: "", label: all };
  const chosen = options.find((option) => option.value === value);
  return (
    <Combobox<FilterOption>
      items={[everything, ...options]}
      value={chosen ?? everything}
      onValueChange={(option) => onChange(option?.value ?? "")}
      open={isOpen}
      onOpenChange={setIsOpen}
      itemToStringLabel={(option) => option.label}
      isItemEqualToValue={(a, b) => a.value === b.value}
      autoHighlight
    >
      <ComboboxTrigger
        id={id}
        aria-label={label}
        render={
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "min-w-0 max-w-56 justify-between border-input bg-input/30 px-3 font-normal",
              chosen?.look && "pl-1.5",
              className,
            )}
          />
        }
      >
        {lookOf(chosen ?? everything)}
      </ComboboxTrigger>
      <ComboboxContent align="end" className="min-w-64">
        <ComboboxInput showTrigger={false} placeholder={t("Search")} aria-label={t("Search")} />
        <ComboboxEmpty>{t("Nothing found")}</ComboboxEmpty>
        <ComboboxList>
          {(option: FilterOption) => (
            <ComboboxItem key={option.value} value={option}>
              {lookOf(option)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

interface ChoiceFilterProps {
  field: Field;
  value: string;
  onChange: (value: string) => void;
  /** What is shown as long as nothing is chosen, if that is not everything. */
  usual?: string | undefined;
  className?: string;
}

/** For a status and the like, in its colours. */
export function ChoiceFilter({ field, usual, ...props }: ChoiceFilterProps) {
  if (field.kind !== "choice") return null;
  const all = t("{field}: all", { field: field.label });
  const options: FilterOption[] = field.options.map((option) => ({
    value: option,
    label: option,
    look: <Choice field={field.name} option={option} />,
  }));
  return (
    <FilterSelect
      label={field.label}
      all={usual ?? all}
      options={usual ? [...options, { value: ALL, label: all }] : options}
      {...props}
    />
  );
}

/** Everyone who is still here. */
export function usePeopleOptions(): FilterOption[] {
  const actors = useActors();
  return actors
    .filter((actor) => !actor.disabled)
    .map((actor) => {
      const label = displayName(actor, actors, language);
      const look = (
        <span className="flex min-w-0 items-center gap-1.5">
          <Person actor={actor} />
          <span className="truncate">{label}</span>
        </span>
      );
      return { value: actor.id, label, look };
    });
}

export const useProjectOptions = (): FilterOption[] =>
  useList("project")
    .map((project) => ({
      value: project.id,
      label: titleOf(project),
      look: <RecordBadge entity={project} />,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
