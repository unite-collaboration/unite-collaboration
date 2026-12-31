import type { ComponentType } from "react";
import type { z } from "zod";
import type { Label } from "./fields.js";
import type { Context, RecordType } from "./source.js";

export interface FontFace {
  /** An imported `.ttf`, `.otf`, `.woff` or `.woff2`. */
  src: string;
  weight?: number;
  style?: "normal" | "italic";
}

export interface DesignSystem {
  name: string;
  /** One sentence: what it is for, and how it looks. */
  description: string;
  /** What everybody has to know who makes a template with it, one rule each. Agents read them first. */
  rules: string[];
  /** The fonts it brings along, by the name used as `fontFamily`. The first one is for everything that names none. */
  fonts: Record<string, FontFace[]>;
  /** One sentence about each component the file exports. All of them have to be here, and nothing else. */
  components: Record<string, string>;
  /** Shows every component once. It is drawn when it is uploaded, and is what people see of it. */
  specimen: ComponentType<Context>;
}
/** The default export of the file `index.tsx` of a design system. */
export const defineDesignSystem = (design: DesignSystem): DesignSystem => design;

type Shape = z.ZodObject;
export interface Template<Config extends Shape = Shape> {
  name: Label;
  /** One sentence: when to take it. */
  description: Label;
  /** Records it can be about. Empty for something that stands on its own. */
  records: RecordType[];
  /** It makes no sense without a record. */
  needsRecord?: boolean;
  /**
   * It draws the invoice or the proposal itself, and not something else about it such as a reminder. What the law wants on an
   * invoice then has to be on the page.
   */
  prints?: "invoice" | "proposal";
  /** What can be filled in, as `z.strictObject({ … })` with the fields of the kit. Nothing else is taken. */
  config: Config;
  /** A complete one that is drawn when the template is uploaded, and shown to people and agents. */
  example: z.input<Config>;
  /**
   * What an asset starts with, worked out from its record without any AI: a slide for each heading, for example. `today` is
   * known only here, so that the same config always gives the same page. What is always the same needs no function.
   */
  start?:
    | Partial<z.input<Config>>
    | ((context: Context & { today: string }) => Partial<z.input<Config>>);
  component: ComponentType<Context & { config: z.output<Config> }>;
}
/** The default export of the file `index.tsx` of a template. */
export const defineTemplate = <Config extends Shape>(
  template: { config: Config } & NoInfer<Template<Config>>,
): Template<Config> => template;
