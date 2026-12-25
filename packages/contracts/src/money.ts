import { type EntityDataByType, paymentRhythms } from "./entities.js";

type LineItem = EntityDataByType["line_item"];
export type PaymentRhythm = (typeof paymentRhythms)[number];

/** Fields that hold an amount in cents. */
export const moneyFields: readonly string[] = ["amount", "tax", "unitPrice"];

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

export interface Series {
  startsOn: string;
  endsOn: string | null;
  rhythm: PaymentRhythm;
}

/** On which days something with a rhythm is due, up to and including `until`. */
export function datesOf({ startsOn, endsOn, rhythm }: Series, until: string): string[] {
  const last = endsOn && endsOn < until ? endsOn : until;
  const dates: string[] = [];
  for (let count = 0; count < 1_200; count++) {
    const on = addMonths(startsOn, count * MONTHS[rhythm]);
    if (on > last) break;
    dates.push(on);
  }
  return dates;
}
