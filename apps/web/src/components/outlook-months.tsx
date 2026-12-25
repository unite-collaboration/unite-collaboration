import type { OutlookMonth } from "@unite/contracts";
import { lazy, Suspense, useState } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { add } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { locale, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { certaintyFills } from "./coverage";
import { Views } from "./toolbar";

/** Drawing charts takes a lot of code, so it only comes with this page. */
const OutlookChart = lazy(() => import("./outlook-chart"));

const views = [
  { id: "", title: t("Chart") },
  { id: "table", title: t("Table") },
];

const legend = [
  { name: t("Received"), look: certaintyFills.done },
  { name: t("Fixed"), look: certaintyFills.fixed },
  { name: t("Potential"), look: certaintyFills.possible },
  { name: t("Expenses"), look: "bg-muted-foreground/55" },
];

/** When it comes and goes, as a picture or in numbers. */
export function OutlookMonths({
  months,
  undated,
}: {
  months: readonly OutlookMonth[];
  undated: number;
}) {
  const money = useMoney();
  const [view, setView] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("Month by month")}</h2>
        </CardTitle>
        <CardDescription className="col-span-full">
          {undated > 0
            ? t("Without VAT. {amount} of the potential has no date yet and is not in it.", {
                amount: money(undated, 0),
              })
            : t("Without VAT")}
        </CardDescription>
        <CardAction className="row-span-1">
          <Views views={views} current={view} onChange={setView} />
        </CardAction>
      </CardHeader>
      <CardContent className={cn("flex flex-col gap-4", !view && "px-2 sm:px-6")}>
        {view ? (
          <MonthTable months={months} />
        ) : (
          <>
            <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
              <OutlookChart months={months} />
            </Suspense>
            <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-muted-foreground text-xs">
              {legend.map(({ name, look }) => (
                <li key={name} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("size-2.5 rounded-xs", look)} />
                  {name}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MonthTable({ months }: { months: readonly OutlookMonth[] }) {
  const money = useMoney();
  const name = (day: string) =>
    new Date(`${day}T00:00:00`).toLocaleDateString(locale, { month: "short", year: "2-digit" });
  return (
    <Table className="max-sm:text-xs max-sm:[&_:is(td,th)]:px-1.5">
      <TableHeader>
        <TableRow>
          <TableHead className="text-muted-foreground">{t("Month")}</TableHead>
          <TableHead className="text-right text-muted-foreground max-sm:hidden">
            {t("Received")}
          </TableHead>
          <TableHead className="text-right text-muted-foreground">{t("Fixed")}</TableHead>
          <TableHead className="text-right text-muted-foreground">{t("Potential")}</TableHead>
          <TableHead className="text-right text-muted-foreground">{t("Expenses")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="text-right tabular-nums">
        {months.map(({ from, in: income, out }) => (
          <TableRow key={from}>
            <TableCell className="text-left">{name(from)}</TableCell>
            <TableCell className="max-sm:hidden">{money(income.done, 0)}</TableCell>
            <TableCell>
              {/* On a phone there is room for three numbers: what is there is as sure as it gets. */}
              <span className="max-sm:hidden">{money(income.fixed, 0)}</span>
              <span className="sm:hidden">{money(income.done + income.fixed, 0)}</span>
            </TableCell>
            <TableCell>{money(income.possible, 0)}</TableCell>
            <TableCell>{money(add(out), 0)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
