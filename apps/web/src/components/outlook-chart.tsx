import type { OutlookMonth } from "@unite/contracts";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { add } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { useToday } from "@/hooks/use-today";
import { locale, t } from "@/lib/i18n";

const chartConfig = {
  out: { label: t("Expenses"), color: "var(--muted-foreground)" },
  fixed: { label: t("Fixed income"), color: "var(--tone-green)" },
  all: { label: t("With the potential"), color: "var(--tone-green)" },
} satisfies ChartConfig;
type Series = keyof typeof chartConfig;
/** What is on top is drawn last: where nothing is only possible, both lines of the income are one. */
const series: readonly Series[] = ["all", "out", "fixed"];
const names: readonly Series[] = ["fixed", "all", "out"];

/** A short piece of a line, as it is in the chart. What is only possible is dashed. */
function LineKey({ name }: { name: Series }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 4" className="h-1 w-4.5 shrink-0">
      <path
        d="M1 2h16"
        fill="none"
        stroke={chartConfig[name].color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={name === "all" ? DASHES : undefined}
      />
    </svg>
  );
}
const DASHES = "3 5";

const nameOf = (day: string, month: "short" | "long") =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, {
    month,
    ...(month === "long" && { year: "numeric" }),
  });

interface OutlookChartProps {
  months: readonly OutlookMonth[];
  /** Whether each month also has everything before it, so that the lines show if it is enough so far. */
  isSum?: boolean;
}

/** What is sure to come in and what may, against what goes out. After the block `chart-line-multiple` of shadcn. */
export default function OutlookChart({ months, isSum = false }: OutlookChartProps) {
  const money = useMoney();
  const thisMonth = `${useToday().slice(0, 7)}-01`;
  const before = { fixed: 0, all: 0, out: 0 };
  const rows = months.map(({ from, in: income, out }) => {
    const fixed = income.done + income.fixed;
    const row = { fixed, all: fixed + income.possible, out: add(out) };
    if (isSum) for (const name of names) row[name] = before[name] += row[name];
    return { from, ...row };
  });
  const ticks = ticksFor(Math.max(...rows.map(({ all, out }) => Math.max(all, out))));
  return (
    <div className="flex flex-col gap-4">
      <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
        <LineChart
          data={rows}
          accessibilityLayer
          title={t("Income and expenses")}
          margin={{ top: 20, right: 12 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="from"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            padding={{ left: 20 }}
            minTickGap={12}
            tickFormatter={(day: string) => nameOf(day, "short")}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width="auto"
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
            cursor={{ stroke: "var(--border)" }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
              if (!active || !row) return null;
              return (
                <div className="grid min-w-44 gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                  <p className="font-medium">{nameOf(row.from, "long")}</p>
                  {names.map((name) => (
                    <p key={name} className="flex items-center gap-2">
                      <LineKey name={name} />
                      <span className="text-muted-foreground">{chartConfig[name].label}</span>
                      <span className="ml-auto font-medium tabular-nums">
                        {money(row[name], 0)}
                      </span>
                    </p>
                  ))}
                </div>
              );
            }}
          />
          {series.map((name) => (
            <Line
              key={name}
              dataKey={name}
              type="monotone"
              stroke={`var(--color-${name})`}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={name === "all" ? DASHES : undefined}
              dot={false}
              activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-muted-foreground text-xs">
        {names.map((name) => (
          <li key={name} className="flex items-center gap-1.5">
            <LineKey name={name} />
            {chartConfig[name].label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Round numbers in even steps, from nothing up to a little more than there is. */
function ticksFor(most: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(most, 100) / 4));
  const step = size * ([1, 2, 2.5, 5].find((each) => each * size * 4 >= most) ?? 10);
  return [0, 1, 2, 3, 4].map((each) => each * step);
}

/** "12k" is enough beside a chart. */
const shortMoney = (cents: number) =>
  (cents / 100).toLocaleString(locale, { notation: "compact", maximumFractionDigits: 1 });
