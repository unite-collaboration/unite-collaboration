/**
 * Runs the code of templates and draws what comes out. The code runs in a machine of its own inside of this process, without
 * network, files or a clock, see `packages/kit/src/engine`. The process around it is a second wall: it may read only the
 * program itself, gets no secrets, and is ended when it takes too long.
 *
 * No relative imports, see `Helper`.
 */
import {
  type Compiled,
  type Design,
  draw,
  drawExample,
  drawSpecimen,
  type Problem,
  readDesign,
  readTemplate,
  sampleContext,
  start,
  TemplateError,
  type TemplateManifest,
  toLasting,
} from "@unite/kit/engine";

type Context = Parameters<typeof draw>[0]["context"];
export type DrawJob =
  | { task: "read_design"; design: Compiled }
  | { task: "read_template"; template: Compiled; design: Design }
  | {
      task: "example";
      template: Compiled;
      design: Design;
      manifest: TemplateManifest;
      language: "de" | "en";
    }
  | { task: "specimen"; design: Design; language: "de" | "en" }
  | { task: "start"; template: Compiled; design: Design; context: Context & { today: string } }
  | {
      task: "draw";
      template: Compiled;
      design: Design;
      config: object | null;
      context: Context;
      images: Map<string, Uint8Array>;
      title: string;
      date: string;
      /** The same invoice for programs. */
      xml?: string | undefined;
    };
/** What it does not say in words: a PDF, and what is wrong with it. */
export interface Drawn {
  pdf?: Uint8Array;
  problems: Problem[];
  words: string;
}

/** Longer than this, and nobody should have to wait for it again soon. */
const SLOW_MS = 5_000;

process.on("message", async (job: DrawJob) => {
  const start = performance.now();
  try {
    process.send?.({ ok: true, value: await run(job) });
  } catch (error) {
    const isSlow = performance.now() - start > SLOW_MS;
    // Whatever goes wrong here comes from what somebody has uploaded or filled in, even if one of the libraries says it. An
    // invoice is then drawn with the template of unite.
    const said =
      error instanceof TemplateError
        ? { refused: error.message }
        : {
            refused: "It cannot be drawn",
            cause: error instanceof Error ? (error.stack ?? error.message) : String(error),
          };
    process.send?.({ ok: true, value: { ...said, isSlow } });
  }
});
process.on("disconnect", () => process.exit());

async function run(job: DrawJob) {
  switch (job.task) {
    case "read_design": {
      const manifest = await readDesign(job.design);
      const design = { ...job.design, manifest };
      return { manifest, pdf: (await drawSpecimen(design, sampleContext(null, "en"))).pdf };
    }
    case "read_template": {
      const manifest = await readTemplate(job.template, job.design);
      return { manifest, pdf: (await drawExample(job.template, job.design, manifest, "en")).pdf };
    }
    case "specimen":
      return { pdf: (await drawSpecimen(job.design, sampleContext(null, job.language))).pdf };
    case "example":
      return {
        pdf: (await drawExample(job.template, job.design, job.manifest, job.language)).pdf,
      };
    case "start":
      return { config: await start(job.template, job.design, job.context) };
    case "draw": {
      const { context, title, date, xml } = job;
      const drawn = await draw(job);
      if (!("pdf" in drawn)) return { problems: drawn.problems, words: "" };
      const pdf = await toLasting(drawn.pdf, {
        title,
        author: context.own.name,
        language: context.language,
        date: new Date(`${date}T12:00:00Z`),
        ...(xml !== undefined && { xml }),
      });
      const unknown: Problem[] = drawn.missing
        ? [
            {
              path: [],
              message: `No font has these letters, so a question mark is in their place: ${drawn.missing}`,
              code: "unknown_letters",
              values: { letters: drawn.missing },
            },
          ]
        : [];
      return { pdf, problems: [...drawn.problems, ...unknown], words: drawn.words };
    }
  }
}
