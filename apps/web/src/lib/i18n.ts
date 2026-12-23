import type { Language } from "@unite/contracts";
import { german } from "./german";

const KEY = "unite:language";

/** Decided once, by `public/language.js`. Without it, as on the website, it is what the page says. */
export const language: Language =
  typeof document !== "undefined" && document.documentElement.lang.startsWith("de") ? "de" : "en";

/** For dates and numbers, the way they are written where somebody lives: "en-GB" is not "en-US". */
export const locale: string =
  (typeof navigator !== "undefined" &&
    navigator.languages?.find((each) => each.toLowerCase().startsWith(language))) ||
  language;

/** Every text of the app is written in English where it is used. A new one needs a translation. */
export type Text = keyof typeof german;
type Values = Record<string, string | number>;

const fill = (text: string, values: Values) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

/** A text in the language of this person: `t("Back to {title}", { title })`. */
export const t = (text: Text, values: Values = {}): string =>
  fill(language === "de" ? german[text] : text, values);

/** The same for one and for many: `n(3, "{n} task", "{n} tasks")`. */
export const n = (count: number, one: Text, many: Text, values: Values = {}): string =>
  t(count === 1 ? one : many, { n: count.toLocaleString(locale), ...values });

/** For what is only known while running, such as what a server says. Without a translation, it stays. */
export const translate = (text: string): string =>
  language === "de" && Object.hasOwn(german, text) ? german[text as Text] : text;

/** What somebody chose for this device, if they did. */
export const chosenLanguage = () => localStorage.getItem(KEY) as Language | null;

/** Loads the app again, because everything on the page changes. */
export function setLanguage(chosen: Language | null) {
  forgetLanguage();
  if (chosen) localStorage.setItem(KEY, chosen);
  location.reload();
}

export const forgetLanguage = () => localStorage.removeItem(KEY);
