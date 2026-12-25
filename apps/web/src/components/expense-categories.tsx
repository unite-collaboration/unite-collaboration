import { type Finances, useMonthlyCosts } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { nameOfOption } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { places } from "@/lib/navigation";
import { Topic } from "./topic";

/** What the money goes to, the most first. */
export function ExpenseCategories({
  categories,
  expenses,
}: Pick<Finances, "categories" | "expenses">) {
  const money = useMoney();
  const monthly = useMonthlyCosts();
  const most = categories[0]?.amount || 1;
  return (
    <Topic icon={places.expenses.icon} title={t("What it costs")} count={0} href="/expenses">
      {!categories.length && (
        <p className="px-4 py-3 text-muted-foreground">
          {t("Rent, salaries, tools: enter what you pay, once or every month.")}
        </p>
      )}
      {monthly > 0 && (
        <p className="border-b bg-muted/60 px-4 py-2 text-muted-foreground text-xs">
          {t("Fixed costs: {amount} every month", { amount: money(monthly, 0) })}
        </p>
      )}
      <ul className="flex flex-col gap-3 p-4 empty:hidden">
        {categories.map(({ category, amount }) => (
          <li key={category ?? ""} className="flex flex-col gap-1">
            <span className="flex justify-between gap-4">
              <span>{category ? nameOfOption(category) : t("Without category")}</span>
              <span className="tabular-nums">
                <span className="text-muted-foreground text-xs">
                  {Math.round((amount * 100) / (expenses || 1))}%
                </span>{" "}
                <span className="font-medium">{money(amount, 0)}</span>
              </span>
            </span>
            <span aria-hidden="true" className="h-1.5 rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-muted-foreground/55"
                style={{ width: `${(amount * 100) / most}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </Topic>
  );
}
