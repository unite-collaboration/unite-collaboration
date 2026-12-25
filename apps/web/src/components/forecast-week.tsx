import type { ForecastItem, ForecastWeek } from "@unite/contracts";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { useMoney } from "@/hooks/use-settings";
import { useEntity } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { dateOfDay, shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { cn } from "@/lib/utils";

interface ForecastWeekProps {
  week: ForecastWeek;
  isLowest: boolean;
}

/**
 * A week of the forecast, and the payments it is made of. What is overdue is open to begin with: it counts
 * here, but whether it comes is for people to find out.
 */
export function ForecastWeekRows({ week, isLowest }: ForecastWeekProps) {
  const money = useMoney();
  const { from, items, balance } = week;
  const hasOverdue = items.some(({ isOverdue }) => isOverdue);
  const [chosen, setChosen] = useState<boolean>();
  const isOpen = items.length > 0 && (chosen ?? hasOverdue);
  const toggle = () => setChosen(!isOpen);
  return (
    <>
      <TableRow
        {...(items.length > 0 && { onClick: toggle, className: "cursor-pointer" })}
        data-state={isOpen ? "open" : undefined}
      >
        <TableCell>
          <span className="flex flex-wrap items-center gap-2">
            {items.length > 0 ? (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-expanded={isOpen}
                aria-label={t("Payments in the week from {day}", { day: shortDay(from) })}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle();
                }}
              >
                <ChevronRightIcon className={cn("transition-transform", isOpen && "rotate-90")} />
              </Button>
            ) : (
              <span className="size-6" />
            )}
            {shortDay(from)}
            {isLowest && <Badge variant="secondary">{t("Lowest")}</Badge>}
            {hasOverdue && !isOpen && (
              <Badge variant="destructive">{t("With overdue payments")}</Badge>
            )}
          </span>
          {/* On a phone, there is no room for two more columns. */}
          <span className="flex flex-wrap gap-x-3 pl-8 text-xs sm:hidden">
            {week.in > 0 && <span>+{money(week.in)}</span>}
            {week.out > 0 && <span className="text-muted-foreground">−{money(week.out)}</span>}
          </span>
        </TableCell>
        <TableCell className="text-right max-sm:hidden">
          {week.in ? `+${money(week.in)}` : ""}
        </TableCell>
        <TableCell className="text-right text-muted-foreground max-sm:hidden">
          {week.out ? `−${money(week.out)}` : ""}
        </TableCell>
        <TableCell className={cn("text-right font-medium", balance < 0 && "text-destructive")}>
          {money(balance)}
        </TableCell>
      </TableRow>
      {isOpen && items.map((item) => <ItemRow key={`${item.id} ${item.on}`} item={item} />)}
    </>
  );
}

function ItemRow({ item }: { item: ForecastItem }) {
  const money = useMoney();
  const entity = useEntity(item.id);
  const { title, direction, amount, probability, isPaid, isOverdue } = item;
  const day = dateOfDay(item.on);
  const signed = `${direction === "in" ? "+" : "−"}${money(amount)}`;
  return (
    <TableRow data-record={item.id} {...opensLink} className="cursor-pointer">
      <TableCell className="whitespace-normal pl-11">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <a
            href={entity && hrefOf(entity)}
            className="wrap-anywhere rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {title || t("Untitled")}
          </a>
          <span className={cn("text-muted-foreground text-xs", isOverdue && "text-destructive")}>
            {isOverdue
              ? t("overdue since {day}", { day })
              : isPaid
                ? t("paid on {day}", { day })
                : t("due on {day}", { day })}
          </span>
          {!isPaid && probability < 100 && (
            <span className="text-muted-foreground text-xs">
              {t("counted at {n} %", { n: probability })}
            </span>
          )}
        </span>
      </TableCell>
      <TableCell className="text-right max-sm:hidden">{direction === "in" && signed}</TableCell>
      <TableCell className="text-right text-muted-foreground max-sm:hidden">
        {direction === "out" && signed}
      </TableCell>
      <TableCell className="text-right">
        <span className={cn("sm:hidden", direction === "out" && "text-muted-foreground")}>
          {signed}
        </span>
      </TableCell>
    </TableRow>
  );
}
