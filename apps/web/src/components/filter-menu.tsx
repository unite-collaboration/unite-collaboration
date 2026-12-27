import type { EntityType } from "@unite/contracts";
import { ArrowDownIcon, ArrowUpIcon, ListFilterIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsPhone } from "@/hooks/use-mobile";
import type { Sorting } from "@/hooks/use-sorting";
import { fieldOf, titleFieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { columnsOf } from "@/lib/lists";
import { FilterSelect } from "./filter-select";
import { SavedViews } from "./saved-views";

const IsInMenu = createContext(false);

interface FilterMenuProps {
  /** How many are used right now, so that nobody wonders where the rest is. */
  count: number;
  onClear: () => void;
  children: ReactNode;
}

/** What narrows a list down: next to each other, and on a phone behind one button, so that the list itself is in sight. */
export function FilterMenu({ count, onClear, children }: FilterMenuProps) {
  const isPhone = useIsPhone();
  const clear = count > 0 && (
    <Button variant="ghost" size="sm" onClick={onClear}>
      {t("Clear")}
    </Button>
  );
  if (!isPhone) {
    return (
      <div className="ml-auto flex items-center gap-2">
        {clear}
        {children}
        <SavedViews />
      </div>
    );
  }
  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={count ? t("Filter ({n})", { n: count }) : t("Filter")}
              className="relative"
            />
          }
        >
          <ListFilterIcon />
          {count > 0 && (
            <Badge aria-hidden="true" className="absolute -top-1.5 -right-1.5 h-4.5 min-w-4.5 px-1">
              {count}
            </Badge>
          )}
        </PopoverTrigger>
        <PopoverContent align="end">
          <IsInMenu value={true}>{children}</IsInMenu>
          <SavedViews isInMenu />
          {clear}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** One of them. In the menu, there is room to say what it is about. */
export function FilterField({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  const isInMenu = useContext(IsInMenu);
  if (!isInMenu) return children(id);
  return (
    <Field className="gap-1.5 *:not-data-[slot=field-label]:w-full *:not-data-[slot=field-label]:max-w-none">
      <FieldLabel htmlFor={id} className="font-normal text-muted-foreground">
        {label}
      </FieldLabel>
      {children(id)}
    </Field>
  );
}

/** For lists on a phone, where there are no columns to press on. */
export function SortField({ type, sorting }: { type: EntityType; sorting: Sorting }) {
  const isInMenu = useContext(IsInMenu);
  if (!isInMenu) return null;
  const title = titleFieldOf(type);
  const fields = [
    ...(title ? [title] : []),
    ...columnsOf(type).flatMap((name) => fieldOf(type, name) ?? []),
  ];
  return (
    <div className="flex items-end gap-2">
      <FilterSelect
        label={t("Sort by")}
        all={t("Usual order")}
        value={sorting.by ?? ""}
        options={fields.map(({ name, label }) => ({ value: name, label }))}
        onChange={(by) => sorting.sort(by)}
      />
      {sorting.by && (
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={sorting.isDescending ? t("Downwards") : t("Upwards")}
          onClick={() => sorting.sort(sorting.by ?? "", !sorting.isDescending)}
        >
          {sorting.isDescending ? <ArrowDownIcon /> : <ArrowUpIcon />}
        </Button>
      )}
    </div>
  );
}
