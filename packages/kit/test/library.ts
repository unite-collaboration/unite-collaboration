import { beforeAll, describe, expect, it } from "vitest";
import { compile } from "../dist/engine/compile.js";
import {
  type Compiled,
  type Design,
  draw,
  type Painted,
  type Problem,
  readDesign,
  readTemplate,
  sampleContext,
  start,
  type TemplateManifest,
} from "../dist/engine/index.js";
import { fillUp } from "../scripts/fill.mjs";
import { designFiles, designs, templateFiles, templatesOf } from "../scripts/library.mjs";

/** How many files share the work, so that they can run at the same time. */
const PARTS = 4;
/** Longer than anything real, and short enough to be drawn in seconds. */
const MAX_PAGES = 90;

/**
 * Draws every template of the library the way it can come up: with its example, with what it starts with for every record it can
 * be about, with every field as full as it may be, and with as little as it may have. Each in both languages.
 */
export function drawAll(part: number) {
  const all = designs.flatMap((design) =>
    templatesOf(design).map((name) => [design, name] as const),
  );
  const made = new Map<string, Design>();
  beforeAll(async () => {
    for (const design of designs) {
      const compiled = await compile("design_system", designFiles(design));
      made.set(design, { ...compiled, manifest: await readDesign(compiled) });
    }
  });
  describe.each(all.filter((_, index) => index % PARTS === part))("%s/%s", (key, name) => {
    let template: Compiled;
    let manifest: TemplateManifest;
    let design: Design;
    beforeAll(async () => {
      design = made.get(key) as Design;
      template = await compile("template", templateFiles(key, name));
      manifest = await readTemplate(template, design);
    });
    const look = async (
      config: object,
      type: TemplateManifest["records"][number] | null,
      language: "de" | "en",
    ) => {
      const drawn = await draw({
        template,
        design,
        config,
        context: sampleContext(type, language),
        title: name,
        date: "2026-01-01",
      });
      expect(
        drawn.problems.map(({ path, message }: Problem) => `${path.join(".")}: ${message}`),
      ).toEqual([]);
      const painted = drawn as Painted;
      expect(painted.missing).toBe("");
      expect(painted.pages).toBeGreaterThan(0);
      expect(painted.pages).toBeLessThan(MAX_PAGES);
      return painted;
    };
    const about = () => [
      ...(manifest.needsRecord || manifest.records.length > 0 ? [] : [null]),
      ...manifest.records,
    ];

    it("says in both languages what it is and what each field is called", () => {
      expect([
        manifest.name.de,
        manifest.name.en,
        manifest.description.de,
        manifest.description.en,
      ]).not.toContain("");
    });
    it("draws its example", async () => {
      const first = manifest.records[0] ?? null;
      const { words } = await look(manifest.example, first, "de");
      expect(words.length).toBeGreaterThan(3);
      if (!("language" in manifest.example)) await look(manifest.example, first, "en");
    });
    it("draws what it starts with", async () => {
      for (const type of [...about(), ...(manifest.needsRecord ? [] : [null])])
        for (const language of ["de", "en"] as const) {
          const config = await start(template, design, sampleContext(type, language));
          await look(config, type, language);
        }
    });
    it("draws every field as full as it may be", async () => {
      await look(fillUp(manifest.schema, 1), manifest.records[0] ?? null, "de");
    });
    it("has room for large amounts wherever something short goes", async () => {
      await look(fillUp(manifest.schema, "amounts"), manifest.records[0] ?? null, "de");
    });
    it("draws as little as it may have", async () => {
      await look(fillUp(manifest.schema, 0), manifest.records[0] ?? null, "en");
      if (!manifest.needsRecord) await look(fillUp(manifest.schema, 0), null, "de");
    });
  });
}
