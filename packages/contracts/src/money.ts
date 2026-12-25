import { type EntityDataByType, paymentRhythms } from "./entities.js";

type Payment = EntityDataByType["payment"];
type RecurringPayment = EntityDataByType["recurring_payment"];
type Balance = EntityDataByType["balance"];
type LineItem = EntityDataByType["line_item"];
type PaymentRhythm = (typeof paymentRhythms)[number];

/** Fields that hold an amount in cents. */
export const moneyFields: readonly string[] = ["amount", "unitPrice"];

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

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

export interface Total {
  discount: number;
  net: number;
  tax: number;
  gross: number;
}

/**
 * What a proposal costs once, and what it costs again and again. These are never added up: nobody knows for
 * how long the latter goes on.
 */
export function totalOf(
  items: readonly LineItem[],
  discountRate = 0,
): Total & { recurring: ({ rhythm: PaymentRhythm } & Total)[] } {
  const of = (rhythm: PaymentRhythm | null) => items.filter((item) => item.rhythm === rhythm);
  return {
    ...sumOf(of(null), discountRate),
    recurring: paymentRhythms.flatMap((rhythm) => {
      const each = of(rhythm);
      return each.length ? [{ rhythm, ...sumOf(each, discountRate) }] : [];
    }),
  };
}

/**
 * Net, tax and gross in cents, after the discount in percent. Tax is rounded once per rate, the way
 * invoices do it.
 */
function sumOf(items: readonly LineItem[], discountRate: number): Total {
  const byRate = new Map<number, number>();
  let sum = 0;
  for (const { quantity, unitPrice, taxRate } of items) {
    const price = Math.round(quantity * unitPrice);
    sum += price;
    byRate.set(taxRate, (byRate.get(taxRate) ?? 0) + price);
  }
  let [net, tax] = [0, 0];
  for (const [rate, full] of byRate) {
    const reduced = full - Math.round((full * discountRate) / 100);
    net += reduced;
    tax += Math.round((reduced * rate) / 100);
  }
  return { discount: sum - net, net, tax, gross: net + tax };
}

/**
 * How much of a proposal has been paid, is planned to be paid, and has no payment yet. An amount can be paid
 * in as many parts as needed: each of them is a payment. Below zero, more is planned than was offered. What is
 * paid again and again is not part of it, see `totalOf`.
 */
export function billingOf(gross: number, payments: readonly Payment[]) {
  let [paid, planned] = [0, 0];
  for (const { direction, amount, paidOn, recurringId } of payments) {
    if (recurringId) continue;
    const signed = direction === "in" ? amount : -amount;
    if (paidOn) paid += signed;
    else planned += signed;
  }
  return { paid, planned, unplanned: gross - paid - planned };
}

/** A payment, or one date of a recurring one, as the forecast counts it. */
export interface ForecastItem {
  /** Of the payment or the recurring payment. */
  id: string;
  title: string;
  direction: Payment["direction"];
  /** Weighted with its probability. */
  amount: number;
  probability: number;
  /** When it is due, or was paid. */
  on: string;
  isPaid: boolean;
  /** Should have been paid by now. It counts in the first week, but nobody knows when it comes. */
  isOverdue: boolean;
}

export interface ForecastWeek {
  /** First day of the week. */
  from: string;
  in: number;
  out: number;
  /** Expected at the end of the week. */
  balance: number;
  /** What `in` and `out` are made of, by day. */
  items: ForecastItem[];
}

/**
 * How the account will develop, week by week from today on. Starts with the newest known balance,
 * includes what was paid since, and counts what is overdue as if it came in the first week. Amounts
 * are weighted with their probability.
 */
export function forecast(
  balances: readonly Balance[],
  payments: readonly { id: string; data: Payment }[],
  recurring: readonly { id: string; data: RecurringPayment }[],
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
    items: [],
  }));

  const count = (id: string, data: Payment | RecurringPayment, on: string, isPaid: boolean) => {
    const { title, direction, amount, probability } = data;
    if (isPaid && on <= today) {
      // Already part of a balance noted on that day or later.
      if (start && on > start.on) balance += direction === "in" ? amount : -amount;
      return;
    }
    const index = Math.max(0, Math.floor((toTime(on) - toTime(today)) / (7 * 86_400_000)));
    const week = result[index];
    if (!week) return;
    const counted = isPaid ? amount : Math.round((amount * probability) / 100);
    week[direction] += counted;
    if (!counted) return;
    const isOverdue = !isPaid && on < today;
    week.items.push({ id, title, direction, amount: counted, probability, on, isPaid, isOverdue });
  };
  const replaced = new Set<string>();
  for (const { id, data } of payments) {
    const { dueOn, paidOn, recurringId, recurringOn } = data;
    count(id, data, paidOn ?? dueOn, paidOn !== null);
    if (recurringId) replaced.add(`${recurringId} ${recurringOn}`);
  }
  const end = addDays(today, weeks * 7 - 1);
  for (const { id, data } of recurring) {
    for (const on of datesOf(data, end)) {
      if (replaced.has(`${id} ${on}`)) continue;
      count(id, data, on, data.settledUntil !== null && on <= data.settledUntil);
    }
  }
  for (const week of result) {
    balance += week.in - week.out;
    week.balance = balance;
    week.items.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
  }
  return result;
}

/** What should have come in by now. Without it, every balance of the forecast is that much lower. */
export const overdueIncomeOf = (weeks: readonly ForecastWeek[]): number =>
  weeks
    .flatMap(({ items }) => items)
    .filter(({ isOverdue, direction }) => isOverdue && direction === "in")
    .reduce((sum, { amount }) => sum + amount, 0);

/** On which days a recurring payment is due, up to and including `until`. */
export function datesOf(
  { startsOn, endsOn, rhythm }: Pick<RecurringPayment, "startsOn" | "endsOn" | "rhythm">,
  until: string,
): string[] {
  const last = endsOn && endsOn < until ? endsOn : until;
  const dates: string[] = [];
  for (let count = 0; count < 1_200; count++) {
    const on = addMonths(startsOn, count * MONTHS[rhythm]);
    if (on > last) break;
    dates.push(on);
  }
  return dates;
}
