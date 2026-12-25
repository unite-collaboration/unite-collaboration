import type { OutlookMonth } from "@unite/contracts";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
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
const series: readonly Series[] = ["all", "fixed", "out"];
/** How strong the colour below a line begins: the surer, the stronger. */
const depth: Record<Series, number> = { all: 0.25, fixed: 0.6, out: 0.35 };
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

/** What is sure to come in and what may, against what goes out. After the block `chart-area-interactive` of shadcn. */
export default function OutlookChart({ months, isSum = false }: OutlookChartProps) {
  const id = useId();
  const money = useMoney();
  const thisMonth = `${useToday().slice(0, 7)}-01`;
  const before = { fixed: 0, all: 0, out: 0 };
  const rows = months.map(({ from, in: income, out }) => {
    const fixed = income.done + income.fixed;
    const row = { fixed, all: fixed + income.possible, out: add(out) };
    if (isSum) for (const name of names) row[name] = before[name] += row[name];
    return { from, ...row };
  });
  return (
    <div className="flex flex-col gap-4">
      <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
        <AreaChart
          data={rows}
          accessibilityLayer
          title={t("Income and expenses")}
          margin={{ top: 20, left: 12, right: 12 }}
        >
          <defs>
            {series.map((name) => (
              <linearGradient key={name} id={`${id}-${name}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={`var(--color-${name})`} stopOpacity={depth[name]} />
                <stop offset="95%" stopColor={`var(--color-${name})`} stopOpacity={0.03} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="from"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={(day: string) => nameOf(day, "short")}
          />
          <YAxis hide domain={[0, "auto"]} />
          {/* At the edge, it is clear without it that it begins today. */}
          {months.slice(1, -1).some(({ from }) => from === thisMonth) && (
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
            <Area
              key={name}
              dataKey={name}
              type="monotone"
              stroke={`var(--color-${name})`}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={name === "all" ? DASHES : undefined}
              fill={`url(#${id}-${name})`}
              fillOpacity={1}
              activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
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
