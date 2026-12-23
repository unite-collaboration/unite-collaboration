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

const chartConfig = {
  balance: { label: "Balance", color: "var(--primary)" },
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
          <h2>Balance</h2>
        </CardTitle>
        <CardDescription>At the end of each of the next {weeks.length} weeks</CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-6">
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
          <AreaChart data={weeks} accessibilityLayer>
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
                  labelFormatter={(day) => `Week from ${shortDay(String(day))}`}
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
