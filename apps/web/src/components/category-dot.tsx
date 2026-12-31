import type { CategoryColor } from "@unite/contracts";
import { type Category, categoryFills } from "@/lib/categories";
import { titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";

/** What a category is known by next to its name. */
export const CategoryDot = ({ color, className }: { color: CategoryColor; className?: string }) => (
  <span
    aria-hidden="true"
    className={cn("size-2.5 shrink-0 rounded-full", categoryFills[color], className)}
  />
);

export const CategoryName = ({ category }: { category: Category }) => (
  <span className="flex min-w-0 items-center gap-2">
    <CategoryDot color={category.data.color} />
    <span className="truncate">{titleOf(category)}</span>
  </span>
);
