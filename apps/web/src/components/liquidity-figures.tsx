import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useForecast } from "@/hooks/use-forecast";
import { useMoney } from "@/hooks/use-settings";
import { shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Figure {
  title: string;
  value: string;
  note: string;
  isBad?: boolean;
  /** What it would be if things go less well. */
  doubt?: string;
  isDoubtBad?: boolean;
}

/** Whether the money lasts, in four numbers. */
export function LiquidityFigures({ weeks }: { weeks: number }) {
  const money = useMoney();
  const { latest, lowest, overdue, ...total } = useForecast(weeks);
  const cards: Figure[] = [
    {
      title: t("In the bank"),
      value: latest ? money(latest.amount, 0) : t("Unknown"),
      note: latest
        ? t("Entered for {day}", { day: shortDay(latest.on) })
        : t("Enter the balance of your account"),
    },
    {
      title: t("Lowest point"),
      value: money(lowest.balance, 0),
      note: t("In the week from {day}", { day: shortDay(lowest.from) }),
      isBad: lowest.balance < 0,
      ...(overdue > 0 && {
        doubt: t("{amount} without overdue income", {
          amount: money(lowest.balance - overdue, 0),
        }),
        isDoubtBad: lowest.balance < overdue,
      }),
    },
    {
      title: t("Coming in"),
      value: money(total.in, 0),
      note: t("In the next {n} weeks", { n: weeks }),
      ...(total.inAtMost > total.in && {
        doubt: t("Each as far as it is likely. {amount} if all of it comes", {
          amount: money(total.inAtMost, 0),
        }),
      }),
    },
    {
      title: t("Going out"),
      value: money(total.out, 0),
      note: t("In the next {n} weeks", { n: weeks }),
      ...(total.outAtMost > total.out && {
        doubt: t("Each as far as it is likely. {amount} if all of it is due", {
          amount: money(total.outAtMost, 0),
        }),
      }),
    },
  ];
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-4 xl:grid-cols-4">
      {cards.map(({ title, value, note, isBad, doubt, isDoubtBad }) => (
        <Card key={title} size="sm">
          <CardHeader>
            <CardDescription>{title}</CardDescription>
            <CardTitle
              className={cn("font-semibold text-2xl tabular-nums", isBad && "text-destructive")}
            >
              {value}
            </CardTitle>
          </CardHeader>
          <CardFooter className="flex-col items-start gap-1 text-muted-foreground">
            {note}
            {doubt && <span className={cn(isDoubtBad && "text-destructive")}>{doubt}</span>}
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
