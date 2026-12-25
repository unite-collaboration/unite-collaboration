import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { type Finances, useMonthlyCosts } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Figure {
  title: string;
  value: number;
  note: string;
}

/** What is sure, what may come, what it costs, and what is left. */
export function FinanceFigures({ finances }: { finances: Finances }) {
  const money = useMoney();
  const monthly = useMonthlyCosts();
  const { in: income, out, fixed, expenses, atMost } = finances;
  const round = (cents: number) => money(cents, 0);
  const result = fixed - expenses;
  const figures: Figure[] = [
    {
      title: t("Fixed income"),
      value: fixed,
      note: t("{amount} of it is here already", { amount: round(income.done) }),
    },
    {
      title: t("Potential"),
      value: income.possible,
      note: atMost
        ? t("As far as it is likely. {amount} if all of it comes", { amount: round(atMost) })
        : t("Open opportunities and proposals would be here"),
    },
    {
      title: t("Expenses"),
      value: expenses,
      note: monthly
        ? t("Fixed costs: {amount} every month", { amount: round(monthly) })
        : t("{amount} of it is paid", { amount: round(out.done) }),
    },
    {
      title: t("What is left"),
      value: result,
      note: t("{amount} with the potential", { amount: round(result + income.possible) }),
    },
  ];
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 sm:gap-4 xl:grid-cols-4">
      {figures.map(({ title, value, note }) => (
        <Card key={title} size="sm">
          <CardHeader>
            <CardDescription>{title}</CardDescription>
            <CardTitle
              className={cn(
                "font-semibold text-xl tabular-nums sm:text-2xl",
                value < 0 && "text-destructive",
              )}
            >
              {round(value)}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-muted-foreground">{note}</CardFooter>
        </Card>
      ))}
    </div>
  );
}
