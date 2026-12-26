import { addDays, datesOf, isForecast } from "@unite/contracts";
import type { Movement } from "@/lib/finances";
import { useClient, useList } from "./use-sync";
import { useToday } from "./use-today";

/** Far enough to see the next date of something that is paid once a year. */
const AHEAD_DAYS = 366;
const MAX_DATES = 6;

/**
 * The next dates of what is paid again and again that are not settled, and what was agreed differently for some of
 * them.
 */
export function useDates({ id, type, data }: Movement) {
  const client = useClient();
  const today = useToday();
  const own = (useList(type) as readonly Movement[]).filter((each) => each.data.recurringId === id);
  const invoices = useList("invoice").filter(
    ({ data }) => data.incomeId === id && data.status !== "cancelled",
  );
  const { rhythm, dueOn: startsOn, endsOn } = data;
  const dates = rhythm ? datesOf({ rhythm, startsOn, endsOn }, addDays(today, AHEAD_DAYS)) : [];
  const open = dates
    .filter((on) => !data.settledUntil || on > data.settledUntil)
    .map((on) => ({
      on,
      isDue: on <= today,
      /** What replaces this date. */
      single: own.find((each) => each.data.recurringOn === on),
      invoice: invoices.find((each) => each.data.incomeOn === on),
    }))
    // A forecast is done with a date as soon as there is a bill, which is a record of its own.
    .filter(({ isDue, single }) => !(isDue && single && isForecast(data)))
    .slice(0, MAX_DATES);
  return {
    open,
    /** Dates are settled one after the other, so this is about the first one that is open. */
    settle: (on: string) => client.update(type, id, { settledUntil: on }),
  };
}
