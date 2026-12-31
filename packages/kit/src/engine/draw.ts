import { z } from "zod";
import type { FontFace } from "../define.js";
import { sampleContext } from "../samples.js";
import type { Problem } from "../sandbox.js";
import { type Context, type RecordType, recordTypes } from "../source.js";
import type { Compiled } from "./compiled.js";
import { runProgram, TemplateError } from "./machine.js";
import { type Painted, paint } from "./paint.js";

/** What a design system says about itself. */
export interface DesignManifest {
  name: string;
  description: string;
  rules: string[];
  fonts: Record<string, FontFace[]>;
  components: Record<string, string>;
  /** All that a template can import from it. */
  exports: string[];
}
type Both = { en: string; de: string };
/** What a template says about itself. */
export interface TemplateManifest {
  name: Both;
  description: Both;
  records: RecordType[];
  needsRecord: boolean;
  /** The invoice or the proposal itself. */
  prints?: "invoice" | "proposal";
  /** JSON schema of its config, with what each field is called and how it is filled in. */
  schema: Record<string, unknown>;
  example: Record<string, unknown>;
}
export interface Design extends Compiled {
  manifest: DesignManifest;
}

const answerOf = async (...given: Parameters<typeof runProgram>) => {
  const answer = await runProgram(...given);
  if ("problems" in answer) throw new TemplateError(sayAll(answer.problems));
  return answer.value;
};
export const sayAll = (problems: readonly Problem[]) =>
  problems
    .map(({ path, message }) => (path.length ? `${path.join(".")}: ${message}` : message))
    .join("\n");

/** Reads what it says about itself, and refuses what is not in order. Runs its code. */
export const readDesign = async ({ code }: Compiled) =>
  checked(
    designManifest,
    await answerOf({ kind: "design_system", code }, { task: "read" }),
  ) as DesignManifest;
export const readTemplate = async ({ code }: Compiled, design: Design) =>
  checked(
    templateManifest,
    await answerOf({ kind: "template", code, design: design.code }, { task: "read" }),
  ) as TemplateManifest;

/*
 * The machine checks this already, and says better what is wrong. But the code in there could change what checks it, so
 * nothing that comes out is taken for granted.
 */
const words = z.string().max(500);
const both = z.object({ en: words, de: words });
const designManifest = z.object({
  name: words,
  description: words,
  rules: z.array(words).max(100),
  fonts: z.record(
    words,
    z
      .array(
        z.object({
          src: words,
          weight: z.number().optional(),
          style: z.enum(["normal", "italic"]).optional(),
        }),
      )
      .max(30),
  ),
  components: z.record(words, words),
  exports: z.array(words).max(500),
});
const templateManifest = z.object({
  name: both,
  description: both,
  records: z.array(z.enum(recordTypes)).max(recordTypes.length),
  needsRecord: z.boolean(),
  prints: z.enum(["invoice", "proposal"]).optional(),
  schema: z.record(z.string(), z.json()),
  example: z.record(z.string(), z.json()),
});
const MAX_MANIFEST = 500_000;
function checked(schema: z.ZodType, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success || JSON.stringify(result.data).length > MAX_MANIFEST)
    throw new TemplateError("What it says about itself is not in order, or far too long");
  return result.data;
}

const bytesOf = (...all: Compiled["assets"][]) =>
  new Map(
    all.flatMap((assets) =>
      Object.entries(assets).map(([name, { bytes }]) => [name, bytes] as const),
    ),
  );

export interface Drawing {
  template: Compiled;
  design: Design;
  /** Null for what the template starts with. */
  config: object | null;
  context: Context;
  /** The pictures the config and the record name, by the id of their file. */
  images?: ReadonlyMap<string, Uint8Array>;
  title: string;
  date: string;
}
/** Draws an asset. If the config does not fit the template, there are only problems and no pages. */
export async function draw({
  template,
  design,
  config,
  context,
  images,
  title,
  date,
}: Drawing): Promise<Painted | { problems: Problem[] }> {
  const answer = await runProgram(
    { kind: "template", code: template.code, design: design.code },
    { task: "draw", config, context },
  );
  if ("problems" in answer) return answer;
  const assets = new Map([...bytesOf(design.assets, template.assets), ...(images ?? [])]);
  return paint(
    answer.value,
    { fonts: design.manifest.fonts, assets },
    { title, author: context.own.name, language: context.language, date },
    config ?? {},
  );
}

export async function drawSpecimen(design: Design, context: Context): Promise<Painted> {
  const tree = await answerOf(
    { kind: "design_system", code: design.code },
    { task: "draw", context },
  );
  return paint(
    tree,
    { fonts: design.manifest.fonts, assets: bytesOf(design.assets) },
    {
      title: design.manifest.name,
      author: "unite",
      language: context.language,
      date: "2026-01-01",
    },
  );
}

/** What a new asset has in it, worked out from its record. */
export async function start(
  template: Compiled,
  design: Design,
  context: Context & { today: string },
) {
  return (await answerOf(
    { kind: "template", code: template.code, design: design.code },
    { task: "start", context },
  )) as Record<string, unknown>;
}

/** Draws the example the way people will first see it, about an invented record. */
export async function drawExample(
  template: Compiled,
  design: Design,
  manifest: TemplateManifest,
  language: "de" | "en" = "de",
): Promise<Painted> {
  const drawn = await draw({
    template,
    design,
    config: manifest.example,
    context: sampleContext(
      manifest.records[0] ?? null,
      ((manifest.example as { language?: "de" | "en" }).language ?? language) as "de" | "en",
    ),
    title: manifest.name.en,
    date: "2026-01-01",
  });
  if (!("pdf" in drawn))
    throw new TemplateError(`The example does not fit the config:\n${sayAll(drawn.problems)}`);
  if (drawn.problems.length)
    throw new TemplateError(`The example does not fit on its pages:\n${sayAll(drawn.problems)}`);
  return drawn;
}
