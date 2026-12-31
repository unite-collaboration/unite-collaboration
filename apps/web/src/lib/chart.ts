import { locale } from "./i18n";

/** Round numbers in even steps, from nothing up to a little more than there is. */
export function ticksFor(most: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(most, 100) / 4));
  const step = size * ([1, 2, 2.5, 5].find((each) => each * size * 4 >= most) ?? 10);
  return [0, 1, 2, 3, 4].map((each) => each * step);
}

/** "12k" is enough beside a chart. */
export const shortMoney = (cents: number) =>
  (cents / 100).toLocaleString(locale, { notation: "compact", maximumFractionDigits: 1 });
