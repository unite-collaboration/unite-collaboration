import type { EntityDataByType } from "./entities.js";

type Payment = EntityDataByType["payment"];
type Balance = EntityDataByType["balance"];
type LineItem = EntityDataByType["line_item"];

/** Fields that hold an amount in cents. */
export const moneyFields: readonly string[] = ["amount", "unitPrice"];

const MONTHS = { once: 0, monthly: 1, quarterly: 3, yearly: 12 } as const;

/** Days are plain dates without a time zone, so all calculations happen in UTC. */
const toTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => toDay(toTime(day) + days * 86_400_000);

/** The same day some months later, or the last day of that month if it is shorter. */
export function addMonths(day: string, months: number) {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return toDay(Date.UTC(year, month - 1 + months, Math.min(date, last)));
}

/** Net, tax and gross in cents. Tax is rounded once per rate, the way invoices do it. */
export function totalOf(items: readonly LineItem[]) {
  const byRate = new Map<number, number>();
  for (const { quantity, unitPrice, taxRate } of items) {
    byRate.set(taxRate, (byRate.get(taxRate) ?? 0) + Math.round(quantity * unitPrice));
  }
  let [net, tax] = [0, 0];
  for (const [rate, sum] of byRate) {
    net += sum;
    tax += Math.round((sum * rate) / 100);
  }
  return { net, tax, gross: net + tax };
}

export interface ForecastWeek {
  /** First day of the week. */
  from: string;
  in: number;
  out: number;
  /** Expected at the end of the week. */
  balance: number;
}

/**
 * How the account will develop, week by week from today on. Starts with the newest known balance,
 * includes what was paid since, and counts what is overdue as if it came in the first week. Amounts
 * are weighted with their probability.
 */
export function forecast(
  balances: readonly Balance[],
  payments: readonly Payment[],
  today: string,
  weeks = 13,
): ForecastWeek[] {
  const start = balances
    .filter(({ on }) => on <= today)
    .reduce<Balance | undefined>(
      (best, each) => (best && best.on >= each.on ? best : each),
      undefined,
    );
  let balance = start?.amount ?? 0;
  const result: ForecastWeek[] = Array.from({ length: weeks }, (_, index) => ({
    from: addDays(today, index * 7),
    in: 0,
    out: 0,
    balance: 0,
  }));
  const end = addDays(today, weeks * 7);

  for (const payment of payments) {
    const { direction, amount, paidOn, probability } = payment;
    const expected = Math.round((amount * probability) / 100);
    for (const { on, paid } of datesOf(payment, end)) {
      if (paid) {
        // Already part of a balance noted on that day or later.
        const isNew = start ? on > start.on : false;
        if (isNew && on <= today) balance += direction === "in" ? amount : -amount;
        if (on <= today || paidOn === null) continue;
      }
      const index = Math.max(0, Math.floor((toTime(on) - toTime(today)) / (7 * 86_400_000)));
      const week = result[index];
      if (week) week[direction] += paid ? amount : expected;
    }
  }
  for (const week of result) {
    balance += week.in - week.out;
    week.balance = balance;
  }
  return result;
}

/** A repeating payment is one entry. `paidOn` then says up to when it has been paid. */
function* datesOf({ dueOn, paidOn, rhythm, repeatsUntil }: Payment, end: string) {
  const step = MONTHS[rhythm];
  if (!step) {
    if (paidOn) yield { on: paidOn, paid: true };
    else if (dueOn < end) yield { on: dueOn, paid: false };
    return;
  }
  const last = repeatsUntil && repeatsUntil < end ? repeatsUntil : end;
  for (let count = 0; count < 1_200; count++) {
    const on = addMonths(dueOn, count * step);
    if (on > last || on === end) return;
    yield { on, paid: paidOn !== null && on <= paidOn };
  }
}
