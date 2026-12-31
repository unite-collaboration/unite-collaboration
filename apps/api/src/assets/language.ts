import type { Language } from "@unite/contracts";

const GERMAN_COUNTRIES = ["AT", "DE", "CH", "LI"];
/** What a company most likely writes in. */
export const languageOfCountry = (country: string): Language =>
  GERMAN_COUNTRIES.includes(country) ? "de" : "en";

/* Small words nobody can write much without, and which only one of the two has. */
const words: Record<Language, ReadonlySet<string>> = {
  de: new Set(
    "der die das und ist nicht ein eine einen mit für auf von zu wir ich sie es im den dem des auch wie oder werden wird sind haben hat bei aus nach über noch nur kann".split(
      " ",
    ),
  ),
  en: new Set(
    "the and is not a an with for on of to we i you it in this that are be have has at from by as or will can our what when they but was".split(
      " ",
    ),
  ),
};
/** Fewer of them say nothing: a title can be in any language. */
const ENOUGH = 3;

/** The language a text is written in, as far as it can be told. */
export function languageOfText(text: string): Language | undefined {
  const count = { de: 0, en: 0 };
  // The beginning says it, however long the rest is.
  for (const word of text
    .slice(0, 5_000)
    .toLowerCase()
    .split(/[^\p{L}]+/u)) {
    if (words.de.has(word)) count.de++;
    if (words.en.has(word)) count.en++;
  }
  if (Math.max(count.de, count.en) < ENOUGH || count.de === count.en) return undefined;
  return count.de > count.en ? "de" : "en";
}
