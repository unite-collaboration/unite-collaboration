// Draws the assets of the demo, which has no server that could: what they say is in `src/demo/assets/made.json`, and everything
// else in that folder comes from here. Run it again after a change to the templates that come with unite:
//   pnpm --filter @unite/kit build && node apps/website/scripts/assets.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { compile } from "../../../packages/kit/dist/engine/compile.js";
import {
  draw,
  readDesign,
  readTemplate,
  sampleContext,
  start,
} from "../../../packages/kit/dist/engine/index.js";
import { designFiles, templateFiles } from "../../../packages/kit/scripts/library.mjs";

const folder = new URL("../src/demo/assets/", import.meta.url);
const built = new URL("../../../packages/kit/dist/library/", import.meta.url);
const made = JSON.parse(readFileSync(new URL("made.json", folder), "utf8"));
const library = JSON.parse(readFileSync(new URL("index.json", built), "utf8"));
const save = (name, content) => writeFileSync(new URL(name, folder), content);
for (const name of readdirSync(folder)) if (name !== "made.json") rmSync(new URL(name, folder));

const templates = library.templates.filter(
  ({ key, isStarter }) => isStarter || made.some(({ template }) => template === key),
);
for (const { hash } of [...library.designs, ...templates]) {
  const picture = readFileSync(new URL(`${hash}.webp`, built));
  save(
    `${hash}.webp`,
    await sharp(picture).resize({ width: 480 }).webp({ quality: 78 }).toBuffer(),
  );
}

const manifests = {};
for (const { name, template: key, config } of made) {
  const [design, template] = key.split("/");
  const system = await compile("design_system", designFiles(design));
  system.manifest = await readDesign(system);
  const compiled = await compile("template", templateFiles(design, template));
  const manifest = await readTemplate(compiled, system);
  const { today: _, ...context } = sampleContext(null, "en");
  context.own = {
    ...context.own,
    name: "Studio Example",
    address: ["Sample Street 1", "1010 Vienna"],
    email: "hello@studio.example",
    phone: "",
    website: "studio.example",
  };
  const whole = { ...(await start(compiled, system, context)), ...config };
  const { pdf, problems } = await draw({
    template: compiled,
    design: system,
    config: whole,
    context: { ...context, language: "en" },
    title: name,
    date: "2026-01-01",
  });
  if (!pdf || problems.length) throw new Error(`${name}: ${JSON.stringify(problems, null, 2)}`);
  const temporary = mkdtempSync(join(tmpdir(), "demo-assets-"));
  writeFileSync(join(temporary, "it.pdf"), pdf);
  execFileSync("pdftoppm", ["-scale-to-x", "1200", "-scale-to-y", "-1", "-png", "it.pdf", "page"], {
    cwd: temporary,
  });
  const pages = readdirSync(temporary)
    .filter((file) => file.endsWith(".png"))
    .sort();
  for (const [index, page] of pages.entries())
    save(
      `${name}-${index}.webp`,
      await sharp(join(temporary, page)).webp({ quality: 80 }).toBuffer(),
    );
  rmSync(temporary, { recursive: true });
  manifests[library.templates.find((each) => each.key === key).hash] = manifest;
  made.find((each) => each.name === name).whole = { config: whole, pages: pages.length };
}
save(
  "drawn.json",
  JSON.stringify({
    designs: library.designs,
    templates: templates.map(
      ({ key, hash, design, designHash, name, description, records, prints }) => ({
        key,
        hash,
        design,
        designHash,
        title: name.en,
        description: description.en,
        records,
        prints: prints ?? null,
      }),
    ),
    made: made.map(({ name, template, title, about, whole }) => ({
      ...{ name, template, title, about },
      ...whole,
    })),
    manifests,
  }),
);
