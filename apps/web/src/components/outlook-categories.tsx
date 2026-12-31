import type { OutlookEntry, OutlookMonth } from "@unite/contracts";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { useMoney } from "@/hooks/use-settings";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { type CategoryMonth, categoryMonths } from "@/lib/category-months";
import { shortMoney, ticksFor } from "@/lib/chart";
import { nameOfMonth as nameOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { CategoryDot } from "./category-dot";
import { Views } from "./toolbar";

const NOTHING: ChartConfig = {};
const directions = [
  { id: "out", title: t("Expenses") },
  { id: "in", title: t("Income") },
];

/** What each month is made of, in the colours of the categories. One direction at a time: both would be too many colours. */
export default function OutlookCategories({
  months,
  entries,
}: {
  months: readonly OutlookMonth[];
  entries: readonly OutlookEntry[];
}) {
  const money = useMoney();
  const today = useToday();
  const categories = useList("category");
  const [wanted, setWanted] = useState("out");
  const there = directions.filter(({ id }) => entries.some(({ direction }) => direction === id));
  const direction = there.some(({ id }) => id === wanted) ? wanted : (there[0]?.id ?? "out");
  const { series, rows } = useMemo(() => {
    const own = entries.filter((entry) => entry.direction === direction);
    return categoryMonths(own, months, categories, today);
  }, [entries, months, categories, today, direction]);
  const sumOf = ({ parts }: CategoryMonth) => parts.reduce((sum, { amount }) => sum + amount, 0);
  const ticks = ticksFor(Math.max(...rows.map(sumOf)));
  const thisMonth = `${today.slice(0, 7)}-01`;
  return (
    <div className="flex flex-col gap-4">
      {there.length > 1 && (
        <div className="self-center">
          <Views views={there} current={direction} onChange={setWanted} />
        </div>
      )}
      <ChartContainer config={NOTHING} className="aspect-auto h-64 w-full">
        <BarChart
          data={rows}
          accessibilityLayer
          title={t("Month by month, by category")}
          margin={{ top: 20 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="from"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={12}
            tickFormatter={(day: string) => nameOf(day, "short")}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            ticks={ticks}
            domain={[0, ticks.at(-1) ?? 0]}
            tickFormatter={(cents: number) => shortMoney(cents)}
          />
          {months.some(({ from }) => from === thisMonth) && (
            <ReferenceLine
              x={thisMonth}
              stroke="var(--border)"
              strokeDasharray="4 4"
              label={{
                value: t("Today"),
                position: "top",
                fontSize: 11,
                fill: "var(--muted-foreground)",
              }}
            />
          )}
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as CategoryMonth | undefined;
              if (!active || !row) return null;
              return (
                <div className="grid min-w-48 gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                  <p className="flex justify-between gap-4 font-medium">
                    {nameOf(row.from, "long")}
                    <span className="tabular-nums">{money(sumOf(row), 0)}</span>
                  </p>
                  {row.parts.map(({ id, name, color, amount }) => (
                    <p key={id} className="flex items-center gap-2">
                      <CategoryDot color={color} />
                      <span className="max-w-40 truncate text-muted-foreground">{name}</span>
                      <span className="ml-auto pl-3 font-medium tabular-nums">
                        {money(amount, 0)}
                      </span>
                    </p>
                  ))}
                </div>
              );
            }}
          />
          {series.map(({ id, name, color }) => (
            <Bar
              key={id}
              name={name}
              dataKey={(row: CategoryMonth) => row.amounts[id] ?? 0}
              stackId="all"
              fill={`var(--category-${color})`}
              // A line between two parts, in the colour of what is behind them.
              stroke="var(--card)"
              strokeWidth={1.5}
              radius={2}
              maxBarSize={36}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 px-2 text-muted-foreground text-xs">
        {series.map(({ id, name, color, contains }) => (
          <li key={id} className="flex min-w-0 items-center gap-1.5">
            <CategoryDot color={color} />
            <span className="wrap-anywhere">{contains ? `${name}: ${contains}` : name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
