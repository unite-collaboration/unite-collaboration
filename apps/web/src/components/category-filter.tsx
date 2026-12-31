import type { CategoryKind } from "@unite/contracts";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/use-categories";
import { type Category, WITHOUT } from "@/lib/categories";
import { n, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { CategoryName } from "./category-dot";
import { FilterField } from "./filter-menu";
import { FilterSelect } from "./filter-select";

/** One category of a list of money, or what has none. */
export function CategoryFilter({
  kind,
  ...props
}: {
  kind: CategoryKind;
  value: string;
  onChange: (value: string) => void;
}) {
  const categories = useCategories(kind);
  return (
    <FilterSelect
      label={t("Category")}
      all={t("All categories")}
      options={[
        ...categories.map((category) => ({
          value: category.id,
          label: titleOf(category),
          look: (
            <span className="min-w-0 pl-1.5">
              <CategoryName category={category} />
            </span>
          ),
        })),
        { value: WITHOUT, label: t("Without category") },
      ]}
      {...props}
    />
  );
}

/** Any number of them, of both kinds. */
export function CategoriesFilter({
  chosen,
  onChange,
}: {
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [income, expense] = [useCategories("income"), useCategories("expense")];
  const only = [...income, ...expense].find(({ id }) => id === chosen[0]);
  const describe = () => {
    if (!chosen.length) return <span className="truncate">{t("All categories")}</span>;
    if (chosen.length > 1) return n(chosen.length, "{n} category", "{n} categories");
    return only ? <CategoryName category={only} /> : t("Without category");
  };
  const list = (title: string, categories: readonly Category[]) =>
    categories.length > 0 && (
      <SelectGroup>
        <SelectLabel>{title}</SelectLabel>
        {categories.map((category) => (
          <SelectItem key={category.id} value={category.id}>
            <CategoryName category={category} />
          </SelectItem>
        ))}
      </SelectGroup>
    );
  return (
    <FilterField label={t("Categories")}>
      {(id) => (
        <Select multiple value={[...chosen]} onValueChange={onChange}>
          <SelectTrigger
            id={id}
            size="sm"
            aria-label={t("Categories")}
            className="min-w-0 max-w-56"
          >
            <SelectValue className="min-w-0">{describe}</SelectValue>
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false} className="w-auto min-w-56">
            {list(
              t("Income"),
              income.filter(({ data }) => !data.isPassedOn),
            )}
            {list(
              t("Expenses"),
              expense.filter(({ data }) => !data.isPassedOn),
            )}
            <SelectGroup>
              <SelectItem value={WITHOUT}>{t("Without category")}</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      )}
    </FilterField>
  );
}
