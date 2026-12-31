// Draws templates of the library as pictures, to look at them while working on them:
//   node scripts/look.mjs plain                      the design system itself
//   node scripts/look.mjs plain/invoice [plain/…]    a template with its example and an invented record
//   options: --full (every field as long as it may be), --empty (as little as it may be), --en, --start (what a new one starts with), --config file.json, --color #aa3355, --dpi 70, --out folder
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { compile } from "../dist/engine/compile.js";
import {
  draw,
  drawSpecimen,
  readDesign,
  readTemplate,
  sampleContext,
  sayAll,
  start,
} from "../dist/engine/index.js";
import { fillUp } from "./fill.mjs";
import { designFiles, templateFiles } from "./library.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    en: { type: "boolean" },
    start: { type: "boolean" },
    full: { type: "boolean" },
    empty: { type: "boolean" },
    config: { type: "string" },
    color: { type: "string" },
    dpi: { type: "string", default: "70" },
    out: { type: "string", default: "look" },
  },
});
const language = values.en ? "en" : "de";
const designs = new Map();
const designOf = async (name) => {
  if (!designs.has(name)) {
    const compiled = await compile("design_system", designFiles(name));
    designs.set(name, { ...compiled, manifest: await readDesign(compiled) });
  }
  return designs.get(name);
};
mkdirSync(values.out, { recursive: true });
for (const name of positionals) {
  const [design, template] = name.split("/");
  try {
    const system = await designOf(design);
    let drawn;
    if (!template) drawn = await drawSpecimen(system, sampleContext(null, language));
    else {
      const compiled = await compile("template", templateFiles(design, template));
      const manifest = await readTemplate(compiled, system);
      const context = sampleContext(manifest.records[0] ?? null, language);
      if (values.color) context.own.color = values.color;
      const config = values.config
        ? JSON.parse(readFileSync(values.config, "utf8"))
        : values.full
          ? fillUp(manifest.schema)
          : values.empty
            ? fillUp(manifest.schema, 0)
            : values.start
              ? await start(compiled, system, context)
              : manifest.example;
      const { today: _, ...given } = context;
      drawn = await draw({
        template: compiled,
        design: system,
        config,
        context: { ...given, language: config.language ?? language },
        title: manifest.name[language],
        date: "2026-01-01",
      });
    }
    if (drawn.problems.length) console.log(`${name}: does not fit\n${sayAll(drawn.problems)}`);
    if (!drawn.pdf) continue;
    const file = `${values.out}/${name.replace("/", "-")}`;
    for (const old of readdirSync(values.out))
      if (old.startsWith(`${name.replace("/", "-")}.`)) rmSync(`${values.out}/${old}`);
    writeFileSync(`${file}.pdf`, drawn.pdf);
    execFileSync("pdftoppm", ["-r", values.dpi, "-png", `${file}.pdf`, `${file}.page`]);
    const pages = readdirSync(values.out)
      .filter((each) => each.startsWith(`${name.replace("/", "-")}.page`))
      .map((each) => `${values.out}/${each}`);
    execFileSync("montage", [
      ...pages,
      "-geometry",
      "+8+8",
      "-tile",
      `${Math.min(pages.length, 4)}x`,
      "-background",
      "#8a8a8a",
      `${file}.png`,
    ]);
    for (const page of pages) rmSync(page);
    console.log(
      `${name}: ${drawn.pages} pages, ${Math.round(drawn.pdf.length / 1024)} KB, ${file}.png${drawn.missing ? ` missing letters: ${drawn.missing}` : ""}`,
    );
  } catch (error) {
    console.log(`${name}: ${error.message}`);
  }
}
