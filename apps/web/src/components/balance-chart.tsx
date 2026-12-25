import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import type { useForecast } from "@/hooks/use-forecast";
import { useMoney } from "@/hooks/use-settings";
import { shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";

const chartConfig = {
  balance: { label: t("Balance"), color: "var(--primary)" },
} satisfies ChartConfig;

/** After the block `chart-area-interactive` of shadcn. */
export default function BalanceChart({
  weeks,
  lowest,
}: Pick<ReturnType<typeof useForecast>, "weeks" | "lowest">) {
  const money = useMoney();
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("Balance")}</h2>
        </CardTitle>
        <CardDescription>
          {t("At the end of each of the next {n} weeks", { n: weeks.length })}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-6">
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
          <AreaChart
            data={weeks}
            accessibilityLayer
            title={t("Balance")}
            desc={t(
              "It starts at {start} and ends at {end}. The lowest point is {lowest}, in the week from {day}.",
              {
                start: money(weeks[0]?.balance ?? 0, 0),
                end: money(weeks.at(-1)?.balance ?? 0, 0),
                lowest: money(lowest.balance, 0),
                day: shortDay(lowest.from),
              },
            )}
          >
            <defs>
              <linearGradient id="fill-balance" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-balance)" stopOpacity={0.4} />
                <stop offset="95%" stopColor="var(--color-balance)" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="from"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={shortDay}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={80}
              tickFormatter={(cents: number) => money(cents, 0)}
            />
            <ReferenceLine y={0} stroke="var(--border)" />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(day) => t("Week from {day}", { day: shortDay(String(day)) })}
                  formatter={(cents) => (
                    <span className="font-medium tabular-nums">{money(Number(cents))}</span>
                  )}
                />
              }
            />
            <Area
              dataKey="balance"
              // Straight lines: a curve would show amounts that never happen.
              type="linear"
              // Below zero, too, the colour is under the line.
              baseValue="dataMin"
              fill="url(#fill-balance)"
              stroke="var(--color-balance)"
              strokeWidth={2}
              isAnimationActive={false}
            />
            <ReferenceDot
              x={lowest.from}
              y={lowest.balance}
              r={5}
              fill={lowest.balance < 0 ? "var(--destructive)" : "var(--color-balance)"}
              stroke="var(--card)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
