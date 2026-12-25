import { forecast, overdueIncomeOf } from "@unite/contracts";
import { useMemo } from "react";
import { useList } from "./use-sync";
import { useToday } from "./use-today";

/** How the bank account will develop, week by week. */
export function useForecast(weeks = 13) {
  const today = useToday();
  const balances = useList("balance");
  const payments = useList("payment");
  const recurring = useList("recurring_payment");
  return useMemo(() => {
    const latest = balances
      .map(({ data }) => data)
      .filter(({ on }) => on <= today)
      .reduce<{ on: string; amount: number } | undefined>(
        (best, each) => (best && best.on >= each.on ? best : each),
        undefined,
      );
    const result = forecast(
      balances.map(({ data }) => data),
      payments,
      recurring,
      today,
      weeks,
    );
    const lowest = result.reduce((low, week) => (week.balance < low.balance ? week : low));
    return {
      latest,
      lowest,
      weeks: result,
      /** Counted as if it came at once. Whether it does is another question. */
      overdue: overdueIncomeOf(result),
      in: result.reduce((sum, week) => sum + week.in, 0),
      out: result.reduce((sum, week) => sum + week.out, 0),
    };
  }, [balances, payments, recurring, today, weeks]);
}
