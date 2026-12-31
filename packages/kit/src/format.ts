import type { Language } from "./fields.js";

/*
 * Numbers, amounts and days as people write them. Written by hand, because where templates run there is no `Intl`, and
 * because the same config has to give the same letters for ever.
 */

const NARROW = "\u00a0";
const marks = { de: { group: ".", point: "," }, en: { group: ",", point: "." } };

/** With as many digits after the comma as needed, at most four, or exactly `digits`. */
export function formatNumber(value: number, language: Language, digits?: number): string {
  if (!Number.isFinite(value)) return "–";
  const { group, point } = marks[language];
  // Rounds what is written, not what the machine makes of it: 1.005 is 1.01.
  const places = digits ?? 4;
  const rounded = Number(`${Math.round(Number(`${Math.abs(value)}e${places}`))}e-${places}`);
  const [whole = "0", rest = ""] = rounded.toFixed(places).split(".");
  const decimals = digits === undefined ? rest.replace(/0+$/, "") : rest;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const sign = value < 0 && rounded !== 0 ? "-" : "";
  return `${sign}${grouped}${decimals ? point + decimals : ""}`;
}

const SYMBOLS: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };

/** An amount in cents. */
export function formatMoney(cents: number, language: Language, currency = "EUR"): string {
  const amount = formatNumber(Math.abs(cents) / 100, language, 2);
  const sign = cents < 0 ? "-" : "";
  if (language === "de") return `${sign}${amount}${NARROW}${SYMBOLS[currency] ?? currency}`;
  const symbol = SYMBOLS[currency];
  return symbol ? `${sign}${symbol}${amount}` : `${sign}${currency}${NARROW}${amount}`;
}

export const formatPercent = (value: number, language: Language) =>
  `${formatNumber(value, language)}${language === "de" ? NARROW : ""}%`;

const months = {
  de: "Januar Februar März April Mai Juni Juli August September Oktober November Dezember",
  en: "January February March April May June July August September October November December",
};
const weekdays = {
  de: "Sonntag Montag Dienstag Mittwoch Donnerstag Freitag Samstag",
  en: "Sunday Monday Tuesday Wednesday Thursday Friday Saturday",
};

/** `short`: 31.01.2026. `long`: 31. Januar 2026, or Jänner in Austria. `full` adds the weekday, `month` is only the month. */
export function formatDay(
  day: string,
  language: Language,
  style: "short" | "long" | "full" | "month" = "short",
  country = "",
): string {
  const [year = 0, month = 0, date = 0] = day.slice(0, 10).split("-").map(Number);
  const name = months[language]
    .split(" ")
    [month - 1]?.replace(/^Januar$/, country === "AT" ? "Jänner" : "Januar");
  if (!name) return day;
  const two = (value: number) => String(value).padStart(2, "0");
  if (style === "month") return `${name} ${year}`;
  if (style === "short" && language === "de") return `${two(date)}.${two(month)}.${year}`;
  if (style === "short") return `${date} ${name.slice(0, 3)} ${year}`;
  const long = language === "de" ? `${date}. ${name} ${year}` : `${date} ${name} ${year}`;
  if (style === "long") return long;
  const weekday =
    weekdays[language].split(" ")[new Date(Date.UTC(year, month - 1, date)).getUTCDay()];
  return `${weekday}, ${long}`;
}
