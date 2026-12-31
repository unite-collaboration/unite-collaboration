import type { CategorySum } from "@unite/contracts";
import { SettingsIcon } from "lucide-react";
import { useMonthlyCosts } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { useList } from "@/hooks/use-sync";
import { categoryFills, categoryStripes, WITHOUT } from "@/lib/categories";
import { locale, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { CategoryDot } from "./category-dot";
import { LinkButton } from "./link-button";
import { Topic } from "./topic";

interface CategoryShareProps {
  direction: CategorySum["direction"];
  categories: readonly CategorySum[];
  /** What the page is narrowed down to. */
  chosen: readonly string[];
  onChoose: (ids: string[]) => void;
}

/** What the money comes from, or what it goes to, the most first. A click narrows the whole page down to one or several. */
export function CategoryShare({ direction, categories, chosen, onChoose }: CategoryShareProps) {
  const money = useMoney();
  const known = useList("category");
  const monthly = useMonthlyCosts();
  const isOut = direction === "out";
  const parts = categories.filter((each) => each.direction === direction);
  const all = parts.reduce((sum, { amount }) => sum + amount, 0) || 1;
  const most = Math.max(...parts.map(({ amount }) => amount), 1);
  const { icon } = isOut ? places.expenses : places.income;
  const toggle = (id: string) =>
    onChoose(chosen.includes(id) ? chosen.filter((each) => each !== id) : [...chosen, id]);
  return (
    <Topic
      icon={icon}
      title={isOut ? t("What it costs") : t("Where it comes from")}
      count={0}
      href={isOut ? "/expenses" : "/income"}
    >
      {!parts.length && (
        <p className="px-4 py-3 text-muted-foreground">
          {isOut ? t("Rent, salaries, tools and more.") : t("Services, products and more.")}
        </p>
      )}
      {isOut && monthly > 0 && (
        <p className="border-b bg-muted/60 px-4 py-2 text-muted-foreground text-xs">
          {t("Fixed costs: {amount} every month", { amount: money(monthly, 0) })}
        </p>
      )}
      <ul className="flex flex-col p-2 empty:hidden">
        {parts.map(({ categoryId, amount, sums }) => {
          const id = categoryId ?? WITHOUT;
          const category = known.find((each) => each.id === categoryId);
          const color = category?.data.color ?? "gray";
          const isChosen = chosen.includes(id);
          const width = (part: number) => `${(part * 100) / most}%`;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={isChosen}
                onClick={() => toggle(id)}
                className={cn(
                  "flex min-h-11 w-full flex-col justify-center gap-1.5 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  isChosen && "bg-muted",
                  chosen.length > 0 && !isChosen && "opacity-50",
                )}
              >
                <span className="flex w-full items-baseline justify-between gap-4">
                  <span className="flex min-w-0 items-center gap-2">
                    <CategoryDot color={color} />
                    <span className="wrap-anywhere min-w-0">
                      {category ? titleOf(category) : t("Without category")}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="text-muted-foreground text-xs">
                      {(amount / all).toLocaleString(locale, { style: "percent" })}
                    </span>{" "}
                    <span className="font-medium">{money(amount, 0)}</span>
                  </span>
                </span>
                {/* What is not certain is striped, as everywhere. */}
                <span
                  aria-hidden="true"
                  className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
                >
                  <span
                    className={cn("rounded-full", categoryFills[color])}
                    style={{ width: width(sums.done + sums.fixed) }}
                  />
                  {sums.possible > 0 && (
                    <span
                      className={cn("striped rounded-full", categoryStripes[color])}
                      style={{ width: width(sums.possible) }}
                    />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <LinkButton
        variant="ghost"
        size="sm"
        href="/settings/categories"
        className="m-2 mt-0 self-start text-muted-foreground"
      >
        <SettingsIcon data-icon="inline-start" />
        {t("Edit categories")}
      </LinkButton>
    </Topic>
  );
}
