import { addDays, datesOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useClient, useList } from "./use-sync";
import { useToday } from "./use-today";

/** Far enough to see the next date of something that is paid once a year. */
const AHEAD_DAYS = 366;
const MAX_DATES = 6;

/**
 * The next dates of a recurring payment that are not settled, and what was agreed differently for some of
 * them.
 */
export function useDates({ id, data }: LocalEntity<"recurring_payment">) {
  const client = useClient();
  const today = useToday();
  const own = useList("payment").filter((payment) => payment.data.recurringId === id);
  const open = datesOf(data, addDays(today, AHEAD_DAYS))
    .filter((on) => !data.settledUntil || on > data.settledUntil)
    .slice(0, MAX_DATES)
    .map((on) => ({
      on,
      isDue: on <= today,
      /** What replaces this date. */
      payment: own.find((payment) => payment.data.recurringOn === on),
    }));
  return {
    open,
    /** Dates are settled one after the other, so this is about the first one that is open. */
    settle: (on: string) => client.update("recurring_payment", id, { settledUntil: on }),
  };
}
