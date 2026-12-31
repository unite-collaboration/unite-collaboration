import { z } from "zod";

/*
 * What people can fill in. Everything is an ordinary Zod schema that also says what it is called, so that the same schema
 * makes the form in unite, tells an agent what to write, and refuses what does not fit.
 */

export { z };

/** In one language, or in both that unite speaks. */
export type Label = string | { en: string; de: string };

export interface About {
  /** One short sentence below the field. */
  hint?: Label;
}

const named = (kind: string, label: Label, about: About = {}) => ({
  kind,
  title: typeof label === "string" ? label : label.en,
  ...(typeof label === "string" ? {} : { titleDe: label.de }),
  ...(about.hint && {
    description: typeof about.hint === "string" ? about.hint : about.hint.en,
    ...(typeof about.hint === "string" ? {} : { descriptionDe: about.hint.de }),
  }),
});

type Length = About & { max?: number; min?: number };

/** One line of words. Without `min`, it may stay empty. */
export const line = (label: Label, { max = 80, min = 0, ...about }: Length = {}) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[^\r\n]*$/, "Only one line")
    .meta(named("line", label, about));

/** Several lines. `**bold**`, `*italic*` and `[links](https://…)` work where a component uses `Inline`. */
export const text = (label: Label, { max = 600, min = 0, ...about }: Length = {}) =>
  z
    .string()
    .min(min)
    .max(max)
    .meta(named("text", label, about));

export const number = (
  label: Label,
  { min = -1e12, max = 1e12, ...about }: About & { min?: number; max?: number } = {},
) =>
  z
    .number()
    .min(min)
    .max(max)
    .meta(named("number", label, about));

/** In cents. */
export const money = (label: Label, about: About = {}) =>
  z
    .number()
    .int()
    .min(-1e13)
    .max(1e13)
    .meta(named("money", label, about));

/** Such as 2026-01-31, or empty. */
export const day = (label: Label, about: About = {}) =>
  z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Must be a day such as 2026-01-31")
    .meta(named("day", label, about));

export const flag = (label: Label, about: About = {}) =>
  z.boolean().meta(named("flag", label, about));

/** One of a few. The keys are what is stored, the labels what people see. */
export const choice = <const K extends string>(
  label: Label,
  options: Record<K, Label>,
  about: About = {},
) =>
  z
    .enum(Object.keys(options) as [K, ...K[]])
    .meta({ ...named("choice", label, about), options: options as Record<string, Label> });

/** A picture: the id of a file in unite, or empty. Give it to `Image` as it is. */
export const image = (label: Label, about: About = {}) =>
  z
    .string()
    .regex(/^([0-9a-f-]{36})?$/, "Must be the id of a file")
    .meta(named("image", label, about));

/** Several of the same, which people can put in order. */
export const list = <T extends z.ZodType>(
  label: Label,
  item: T,
  { min = 0, max = 50, ...about }: Length = {},
) =>
  z
    .array(item)
    .min(min)
    .max(max)
    .meta(named("list", label, about));

/** What belongs together, such as a person with a name and a role. */
export const group = <T extends z.ZodRawShape>(label: Label, shape: T, about: About = {}) =>
  z.strictObject(shape).meta(named("group", label, about));

/** One of several kinds, each with fields of its own, such as the layouts of a slide. `layout` says which. */
export function variants<const V extends Record<string, { label: Label; fields: z.ZodRawShape }>>(
  label: Label,
  kinds: V,
  about: About = {},
) {
  type Option = {
    [K in keyof V & string]: z.ZodObject<
      { layout: z.ZodLiteral<K> } & V[K]["fields"],
      z.core.$strict
    >;
  }[keyof V & string];
  const options = Object.entries(kinds).map(([layout, kind]) =>
    z
      .strictObject({ layout: z.literal(layout), ...kind.fields })
      .meta(named("variant", kind.label)),
  );
  return z
    .discriminatedUnion("layout", options as unknown as [Option, ...Option[]])
    .meta(named("variants", label, about));
}

export const languages = {
  de: { en: "German", de: "Deutsch" },
  en: { en: "English", de: "Englisch" },
};
export type Language = keyof typeof languages;
/** What the words are in that the template brings along. */
export const language = () => choice({ en: "Language", de: "Sprache" }, languages);
