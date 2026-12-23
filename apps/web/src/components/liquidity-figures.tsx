import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useForecast } from "@/hooks/use-forecast";
import { useMoney } from "@/hooks/use-settings";
import { shortDay } from "@/lib/fields";
import { cn } from "@/lib/utils";

/** Whether the money lasts, in four numbers. */
export function LiquidityFigures({ weeks }: { weeks: number }) {
  const money = useMoney();
  const { latest, lowest, ...total } = useForecast(weeks);
  const cards = [
    {
      title: "In the bank",
      value: latest ? money(latest.amount, 0) : "Unknown",
      note: latest ? `Entered for ${shortDay(latest.on)}` : "Enter the balance of your account",
    },
    {
      title: "Lowest point",
      value: money(lowest.balance, 0),
      note: `In the week from ${shortDay(lowest.from)}`,
      isBad: lowest.balance < 0,
    },
    { title: "Coming in", value: money(total.in, 0), note: `In the next ${weeks} weeks` },
    { title: "Going out", value: money(total.out, 0), note: `In the next ${weeks} weeks` },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {cards.map(({ title, value, note, isBad }) => (
        <Card key={title} size="sm">
          <CardHeader>
            <CardDescription>{title}</CardDescription>
            <CardTitle
              className={cn("font-semibold text-2xl tabular-nums", isBad && "text-destructive")}
            >
              {value}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-muted-foreground">{note}</CardFooter>
        </Card>
      ))}
    </div>
  );
}
