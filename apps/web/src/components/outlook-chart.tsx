import type { OutlookMonth } from "@unite/contracts";
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { useMoney } from "@/hooks/use-settings";
import { useToday } from "@/hooks/use-today";
import { locale, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { certaintyFills } from "./coverage";

const chartConfig = {
  done: { label: t("Received"), color: "var(--tone-green)" },
  fixed: { label: t("Fixed"), color: "color-mix(in oklab, var(--tone-green) 50%, var(--card))" },
  possible: { label: t("Potential"), color: "var(--tone-green)" },
  out: {
    label: t("Expenses"),
    color: "color-mix(in oklab, var(--muted-foreground) 55%, var(--card))",
  },
} satisfies ChartConfig;

const nameOf = (day: string, month: "short" | "long") =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, {
    month,
    ...(month === "long" && { year: "numeric" }),
  });
const series = ["done", "fixed", "possible", "out"] as const;
const looks = { ...certaintyFills, out: "bg-muted-foreground/55" };

/** Each month: what comes in, by how sure it is, next to what goes out. After the block `chart-bar-stacked` of shadcn. */
export default function OutlookChart({ months }: { months: readonly OutlookMonth[] }) {
  const money = useMoney();
  const thisMonth = `${useToday().slice(0, 7)}-01`;
  const rows = months.map(({ from, in: income, out }) => ({
    from,
    ...income,
    out: out.done + out.fixed + out.possible,
  }));
  const ticks = ticksFor(
    Math.max(
      ...rows.map(({ done, fixed, possible, out }) => Math.max(done + fixed + possible, out)),
    ),
  );
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
      <BarChart
        data={rows}
        accessibilityLayer
        title={t("Month by month")}
        barGap={2}
        margin={{ top: 20 }}
      >
        <defs>
          <pattern
            id="striped"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="var(--color-possible)" fillOpacity={0.12} />
            <rect width="2" height="6" fill="var(--color-possible)" fillOpacity={0.7} />
          </pattern>
        </defs>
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
            const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
            if (!active || !row) return null;
            return (
              <div className="grid min-w-44 gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                <p className="font-medium">{nameOf(row.from, "long")}</p>
                {series.map((name) => (
                  <p key={name} className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-2.5 rounded-xs", looks[name])} />
                    <span className="text-muted-foreground">{chartConfig[name].label}</span>
                    <span className="ml-auto font-medium tabular-nums">{money(row[name], 0)}</span>
                  </p>
                ))}
              </div>
            );
          }}
        />
        <Bar
          dataKey="done"
          stackId="in"
          fill="var(--color-done)"
          maxBarSize={22}
          isAnimationActive={false}
        />
        <Bar
          dataKey="fixed"
          stackId="in"
          fill="var(--color-fixed)"
          maxBarSize={22}
          isAnimationActive={false}
        />
        <Bar
          dataKey="possible"
          stackId="in"
          fill="url(#striped)"
          maxBarSize={22}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
        <Bar
          dataKey="out"
          stackId="out"
          fill="var(--color-out)"
          maxBarSize={22}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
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
