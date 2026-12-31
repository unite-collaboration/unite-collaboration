import {
  type CategoryColor,
  dayThatCounts,
  type OutlookEntry,
  type OutlookMonth,
} from "@unite/contracts";
import { type Category, WITHOUT } from "./categories";
import { t } from "./i18n";
import { titleOf } from "./links";

/** Everything too small, or that looks like another one. */
export const REST = "rest";
/** More colours than these cannot be told apart. */
const MAX_COLORS = 7;

export interface CategorySeries {
  id: string;
  name: string;
  color: CategoryColor;
  /** The names of all that is in it, if it is several. */
  contains?: string;
}

export interface CategoryMonth {
  from: string;
  /** By the id of a series. */
  amounts: Record<string, number>;
  /** All of it by name, the most first, also what is in the rest. */
  parts: { id: string; name: string; color: CategoryColor; amount: number }[];
}

/**
 * How much of each category there is in each month. Each has the colour people gave it, and no two in the picture have the same:
 * the smaller one of them is in the rest, and so is all that is gray.
 */
export function categoryMonths(
  entries: readonly OutlookEntry[],
  months: readonly OutlookMonth[],
  categories: readonly Category[],
  today: string,
): { series: CategorySeries[]; rows: CategoryMonth[] } {
  const describe = (id: string): CategorySeries => {
    const found = categories.find((each) => each.id === id);
    return {
      id,
      name: found ? titleOf(found) : t("Without category"),
      color: found?.data.color ?? "gray",
    };
  };
  const totals = new Map<string, number>();
  const byMonth = new Map<string, Map<string, number>>();
  for (const entry of entries) {
    if (entry.on === null) continue;
    const id = entry.categoryId ?? WITHOUT;
    const month = `${dayThatCounts(entry, today).slice(0, 7)}-01`;
    const amounts = byMonth.get(month) ?? new Map<string, number>();
    amounts.set(id, (amounts.get(id) ?? 0) + entry.amount);
    byMonth.set(month, amounts);
    totals.set(id, (totals.get(id) ?? 0) + entry.amount);
  }
  const all = [...totals]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => describe(id));
  const used = new Set<CategoryColor>(["gray"]);
  const series: CategorySeries[] = [];
  const rest: CategorySeries[] = [];
  for (const each of all) {
    if (used.has(each.color) || series.length === MAX_COLORS) rest.push(each);
    else {
      used.add(each.color);
      series.push(each);
    }
  }
  const [single] = rest;
  if (single)
    series.push({
      id: REST,
      name: rest.length === 1 ? single.name : t("The rest"),
      color: "gray",
      ...(rest.length > 1 && { contains: rest.map(({ name }) => name).join(", ") }),
    });
  const isInRest = new Set(rest.map(({ id }) => id));
  const rows = months.map(({ from }): CategoryMonth => {
    const found = [...(byMonth.get(from) ?? [])].filter(([, amount]) => amount > 0);
    const amounts: Record<string, number> = {};
    for (const [id, amount] of found) {
      const key = isInRest.has(id) ? REST : id;
      amounts[key] = (amounts[key] ?? 0) + amount;
    }
    const parts = found
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => ({ ...describe(id), amount }));
    return { from, amounts, parts };
  });
  return { series, rows };
}
