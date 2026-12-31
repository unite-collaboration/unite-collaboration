import {
  type CategoryColor,
  type CategoryKind,
  categoryColors,
  type EntityData,
  type EntityDataByType,
  type EntityType,
} from "./entities.js";

type Category = EntityDataByType["category"];

/** What every workspace starts with. People change them like their own, and can delete all of them. */
export interface DefaultCategory extends Category {
  id: string;
}
const starting = (kind: CategoryKind, first: number, all: [string, CategoryColor, boolean?][]) =>
  all.map(([title, color, isPassedOn = false], index): DefaultCategory => {
    const id = `00000000-0000-4000-8000-${String(first + index).padStart(12, "0")}`;
    return { id, kind, title, color, isPassedOn, position: `a${index.toString(36).toUpperCase()}` };
  });

/** The same ids in every workspace. The migration `0044` has made them where there was a workspace already. */
export const defaultCategories: readonly DefaultCategory[] = [
  ...starting("income", 101, [
    ["Services", "blue"],
    ["Products", "violet"],
    ["Funding", "teal"],
    ["Other", "gray"],
    ["VAT", "gray", true],
  ]),
  ...starting("expense", 201, [
    ["Personnel", "blue"],
    ["Contractors", "teal"],
    ["Rent", "yellow"],
    ["Software", "violet"],
    ["Equipment", "pink"],
    ["Marketing", "red"],
    ["Travel", "green"],
    ["Insurance", "gray"],
    ["Taxes", "gray"],
    ["Other", "gray"],
    ["VAT", "gray", true],
  ]),
];

/** Money that comes in has the same categories, from the first talk to the invoice. */
const kinds: Partial<Record<EntityType, CategoryKind>> = {
  opportunity: "income",
  proposal: "income",
  income: "income",
  invoice: "income",
  expense: "expense",
};
export const categoryKindOf = (type: EntityType) => kinds[type];

/** By which fields a new record comes from another one, whose category it takes over. The first one that has any decides. */
export const categorySources: Partial<Record<EntityType, readonly string[]>> = {
  proposal: ["opportunityId"],
  income: ["recurringId", "proposalId"],
  invoice: ["incomeId", "proposalId"],
  expense: ["recurringId"],
};

/** The category a new record begins with, as far as nobody has said otherwise. */
export function inheritedCategory(
  type: EntityType,
  data: object,
  read: (id: string) => { type: EntityType; data: EntityData } | undefined,
  /** Two incomes may say that each is a date of the other. */
  steps = 5,
): string | null {
  if (!steps) return null;
  for (const field of categorySources[type] ?? []) {
    const source = read((data as Record<string, string | null>)[field] ?? "");
    if (!source) continue;
    const own = "categoryId" in source.data ? source.data.categoryId : null;
    const found = own ?? inheritedCategory(source.type, source.data, read, steps - 1);
    if (found) return found;
  }
  return null;
}

/** The first colour that is used the least, so that what is new can be told apart. Gray is for what somebody wants quiet. */
export function nextColor(others: readonly Pick<Category, "color">[]): CategoryColor {
  const used = (color: CategoryColor) => others.filter((each) => each.color === color).length;
  return categoryColors
    .filter((color) => color !== "gray")
    .reduce((best, color) => (used(color) < used(best) ? color : best));
}
