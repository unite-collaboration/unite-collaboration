// Makes what unite itself draws with ready to be used, see `src/library.ts`. Whatever does not work stops the build.
//   node scripts/precompile.mjs --all --out <folder>   everything in `library`, for the demo. It never goes into the app.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import sharp from "sharp";
import { compile } from "../dist/engine/compile.js";
import {
  drawExample,
  drawSpecimen,
  freeze,
  pack,
  readDesign,
  readTemplate,
  releaseHash,
  sampleContext,
} from "../dist/engine/index.js";
import { builtIn, designFiles, designs, templateFiles, templatesOf } from "./library.mjs";

const { values } = parseArgs({ options: { all: { type: "boolean" }, out: { type: "string" } } });
const folder = values.out
  ? pathToFileURL(`${values.out}/`)
  : new URL("../dist/library/", import.meta.url);
/** Looks good on a card, also on a sharp screen. */
const PREVIEW = 640;

let pdfium;
async function previewOf(pdf) {
  pdfium ??= await PDFiumLibrary.init();
  const document = await pdfium.loadDocument(pdf);
  const { data, width, height } = await document
    .getPage(0)
    .render({ scale: 1.6, render: "bitmap" });
  document.destroy();
  return sharp(data, { raw: { width, height, channels: 4 } })
    .resize({ width: PREVIEW, height: PREVIEW, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}
const save = (hash, { manifest, source, compiled, preview }) => {
  const write = (name, content) => writeFileSync(new URL(`${hash}.${name}`, folder), content);
  write("json", JSON.stringify(manifest));
  write("zip", source);
  write("gz", freeze(compiled));
  write("webp", preview);
};

/** Everything somebody has to know to make one, with the exact types. */
function guide() {
  const words = readFileSync(new URL("../library/GUIDE.md", import.meta.url), "utf8");
  const names = [
    "define",
    "fields",
    "source",
    "elements",
    "words",
    "drawings",
    "format",
    "style",
    "color",
  ];
  const types = names.map((name) =>
    readFileSync(new URL(`../dist/${name}.d.ts`, import.meta.url), "utf8"),
  );
  return `${words}\n## All of @unite/kit\n\n\`\`\`ts\n${types.join("\n")}\`\`\`\n`;
}

const loaded = new Map();
async function loadDesign(key) {
  if (loaded.has(key)) return loaded.get(key);
  const files = designFiles(key);
  const compiled = await compile("design_system", files);
  const { zip, hash: filesHash } = pack(files);
  const design = { ...compiled, manifest: await readDesign(compiled) };
  const result = { design, compiled, zip, hash: releaseHash("design_system", filesHash) };
  loaded.set(key, result);
  return result;
}
async function makeDesign(key) {
  const { design, compiled, zip, hash } = await loadDesign(key);
  const { pdf } = await drawSpecimen(design, sampleContext(null, "en"));
  save(hash, {
    manifest: design.manifest,
    source: zip,
    compiled,
    preview: await previewOf(pdf),
  });
  const { name, description } = design.manifest;
  return { key, hash, name, description };
}
async function makeTemplate(design, name) {
  const { design: made, hash: designHash } = await loadDesign(design);
  const files = templateFiles(design, name);
  const compiled = await compile("template", files);
  const { zip, hash: filesHash } = pack(files);
  const manifest = await readTemplate(compiled, made);
  const { pdf } = await drawExample(compiled, made, manifest, "en");
  const hash = releaseHash("template", filesHash, designHash);
  save(hash, { manifest, source: zip, compiled, preview: await previewOf(pdf) });
  const key = `${design}/${name}`;
  return {
    key,
    hash,
    design,
    designHash,
    name: manifest.name,
    description: manifest.description,
    records: manifest.records,
    needsRecord: manifest.needsRecord,
    ...(manifest.prints && { prints: manifest.prints }),
  };
}

if (isMainThread) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const keys = values.all
    ? designs.flatMap((design) => templatesOf(design).map((name) => `${design}/${name}`))
    : builtIn;
  const templates = keys.map((key) => key.split("/"));
  const jobs = [...new Set(templates.map(([design]) => design))].flatMap((design) => [
    [design],
    ...templates.filter(([each]) => each === design),
  ]);
  const waiting = [...jobs];
  const made = new Map();
  const failed = [];
  const count = Math.min(availableParallelism(), 8);
  await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(fileURLToPath(import.meta.url), {
            argv: process.argv.slice(2),
          });
          const next = () => {
            const job = waiting.shift();
            if (job) return worker.postMessage(job);
            worker.terminate();
            resolve();
          };
          worker.on("message", ({ job, entry, error }) => {
            if (error) failed.push(`${job.join("/")}: ${error}`);
            else made.set(job.join("/"), entry);
            next();
          });
          worker.on("error", reject);
          next();
        }),
    ),
  );
  const entriesOf = (length) =>
    jobs.filter((job) => job.length === length).flatMap((job) => made.get(job.join("/")) ?? []);
  const index = { designs: entriesOf(1), templates: entriesOf(2) };
  writeFileSync(new URL("index.json", folder), JSON.stringify(index));
  writeFileSync(new URL("guide.md", folder), guide());
  console.log(`${index.templates.length} templates in ${index.designs.length} design systems`);
  if (failed.length) {
    console.error(failed.join("\n\n"));
    process.exitCode = 1;
  }
} else {
  parentPort.on("message", async (job) => {
    try {
      const entry = await (job.length === 1 ? makeDesign(job[0]) : makeTemplate(...job));
      parentPort.postMessage({ job, entry });
    } catch (error) {
      parentPort.postMessage({ job, error: error.message });
    }
  });
}
