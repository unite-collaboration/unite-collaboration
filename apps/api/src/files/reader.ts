/**
 * Reads what is in a file: its text, and a small picture of it. Runs as a process of its own, because
 * files come from anywhere and the libraries below do not always survive damaged ones.
 *
 * No relative imports, see `Helper`.
 */
import { mkdtemp, readFile, symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { strFromU8, unzipSync } from "fflate";
import sharp, { type Sharp } from "sharp";
import { createWorker, type Worker } from "tesseract.js";

const MAX_TEXT_LENGTH = 2_000_000;
const PREVIEW_SIZE = 1_200;
const MAX_PIXELS = 150_000_000;
/** Pages without text are read letter by letter, which takes about a second each. */
const MAX_SCANNED_PAGES = 100;
const SCAN_DPI = 200;
/** A plan as large as a wall is drawn smaller: a page of a PDF can claim any size, and all of it would be in memory. */
const MAX_PAGE_PIXELS = 60_000_000;
/** Below this many percent, what was recognized is mostly leaves and fur. */
const MIN_CONFIDENCE = 60;
/** Without a single word as certain as this one, there is no text: a face is full of `4`, `|` and `é`. */
const CONVINCING = { confidence: 80, pattern: /[\p{L}\d]{3,}/u };
const MAX_UNPACKED_BYTES = 200_000_000;

interface Result {
  text: string;
  preview: boolean;
}

process.on("message", async ({ path, previewPath }: { path: string; previewPath: string }) => {
  try {
    process.send?.({ ok: true, value: await read(path, previewPath) });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());

async function read(path: string, previewPath: string): Promise<Result> {
  const bytes = await readFile(path);
  const { text, preview } = await dispatch(bytes, previewPath);
  // Postgres cannot store the character 0.
  const clean = text
    .replaceAll("\0", "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return { text: clean.trim().slice(0, MAX_TEXT_LENGTH), preview };
}

/** Decides by content. Names and types are only what somebody says. */
async function dispatch(bytes: Buffer, previewPath: string): Promise<Result> {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return readPdf(bytes, previewPath);
  if (bytes.subarray(0, 4).equals(Buffer.from("PK\x03\x04"))) {
    return { text: readOffice(bytes), preview: false };
  }
  const image = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .metadata()
    .catch(() => undefined);
  if (image?.format) return readImage(bytes, previewPath);
  return { text: readPlainText(bytes), preview: false };
}

async function readPdf(bytes: Buffer, previewPath: string): Promise<Result> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(bytes);
  const texts: string[] = [];
  let length = 0;
  let scanned = 0;
  let preview = false;
  for (const page of document.pages()) {
    const { originalWidth, originalHeight } = page.getOriginalSize();
    const largest = Math.sqrt(MAX_PAGE_PIXELS / Math.max(1, originalWidth * originalHeight));
    const render = async (dpi: number) => {
      const scale = Math.min(dpi / 72, largest);
      const { data, width, height } = await page.render({ scale, render: "bitmap" });
      return sharp(data, { raw: { width, height, channels: 4 }, limitInputPixels: MAX_PIXELS });
    };
    if (!preview) {
      await savePreview(await render(144), previewPath);
      preview = true;
    }
    let text = page.getText();
    if (!text.trim() && scanned < MAX_SCANNED_PAGES) {
      scanned++;
      text = await recognize(await (await render(SCAN_DPI)).png().toBuffer());
    }
    texts.push(text.replaceAll("\r\n", "\n"));
    length += text.length;
    if (length > MAX_TEXT_LENGTH) break;
  }
  document.destroy();
  library.destroy();
  return { text: texts.join("\n\n"), preview };
}

async function readImage(bytes: Buffer, previewPath: string): Promise<Result> {
  const image = () => sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate();
  await savePreview(image(), previewPath);
  // Small print needs a certain size, and huge photos only take longer.
  const legible = image().resize(2_400, 2_400, { fit: "inside", withoutEnlargement: true });
  return {
    text: await recognize(await legible.flatten({ background: "white" }).png().toBuffer()),
    preview: true,
  };
}

async function savePreview(image: Sharp, path: string) {
  await image
    .resize(PREVIEW_SIZE, PREVIEW_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path);
}

let recognizer: Promise<Worker> | undefined;

async function recognize(image: Buffer): Promise<string> {
  recognizer ??= startRecognizer();
  const { data } = await (await recognizer).recognize(image, {}, { blocks: true });
  const lines = (data.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines),
  );
  const isText = lines.some(({ words }) =>
    words.some(
      ({ text, confidence }) =>
        confidence >= CONVINCING.confidence && CONVINCING.pattern.test(text),
    ),
  );
  if (!isText) return "";
  return lines
    .map(({ words }) =>
      words
        .filter(({ confidence }) => confidence >= MIN_CONFIDENCE)
        .map(({ text }) => text)
        .join(" "),
    )
    .filter((line) => /\p{L}{2,}|\d{2,}/u.test(line))
    .join("\n");
}

/** The languages come as packages, so that nothing has to be downloaded. */
async function startRecognizer() {
  const require = createRequire(import.meta.url);
  const langPath = await mkdtemp(join(tmpdir(), "unite-languages-"));
  for (const language of ["deu", "eng"]) {
    const folder = dirname(require.resolve(`@tesseract.js-data/${language}/package.json`));
    const name = `${language}.traineddata.gz`;
    await symlink(join(folder, "4.0.0_best_int", name), join(langPath, name));
  }
  return createWorker(["deu", "eng"], 1, { langPath, cacheMethod: "none" });
}

/** Word, Excel, PowerPoint and OpenDocument files are archives with XML inside. */
function readOffice(bytes: Buffer): string {
  let unpacked = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      const wanted =
        /^(word\/(document|header\d*|footer\d*|footnotes)|xl\/(sharedStrings|worksheets\/[^/]+)|ppt\/(slides|notesSlides)\/[^/]+|content)\.xml$/.test(
          name,
        );
      if (wanted) unpacked += originalSize;
      if (unpacked > MAX_UNPACKED_BYTES) throw new Error("The file is too large when unpacked");
      return wanted;
    },
  });
  const names = Object.keys(files).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const xml = (name: string) => strFromU8(files[name] as Uint8Array);
  const shared = files["xl/sharedStrings.xml"]
    ? elements(xml("xl/sharedStrings.xml"), "si").map((entry) => toText(entry, "t"))
    : [];
  return names
    .filter((name) => name !== "xl/sharedStrings.xml")
    .map((name) =>
      name.startsWith("xl/") ? readSheet(xml(name), shared) : readParagraphs(xml(name)),
    )
    .join("\n\n");
}

/** Word: w:p and w:t. PowerPoint: a:p and a:t. OpenDocument: text:p and text:h. */
function readParagraphs(xml: string) {
  const open = xml.includes("<office:document-content");
  const paragraphs = open
    ? [...xml.matchAll(/<text:(?:p|h)\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:(?:p|h)>)/g)].map(
        ([, content]) =>
          decode(
            (content ?? "")
              .replace(/<text:(tab|s|line-break)\b[^>]*>/g, " ")
              .replace(/<[^>]+>/g, ""),
          ),
      )
    : elements(xml, "p").map((content) =>
        toText(content.replace(/<\w+:(tab|br)\b[^>]*\/>/g, "<w:t> </w:t>"), "t"),
      );
  return paragraphs.join("\n");
}

function readSheet(xml: string, shared: string[]) {
  return elements(xml, "row")
    .map((row) =>
      [...row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
        .map(([, attributes = "", content = ""]) => {
          const value = toText(content, "v");
          if (/\bt="s"/.test(attributes)) return shared[Number(value)] ?? "";
          return value || toText(content, "t");
        })
        .filter(Boolean)
        .join(" | "),
    )
    .filter(Boolean)
    .join("\n");
}

/** What is between the tags of the given name, whatever their namespace. */
function elements(xml: string, name: string): string[] {
  const pattern = new RegExp(
    `<(?:\\w+:)?${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`,
    "g",
  );
  return [...xml.matchAll(pattern)].map(([, content]) => content ?? "");
}

const toText = (xml: string, name: string) => decode(elements(xml, name).join(""));

const entities: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (!code.startsWith("#")) return entities[code] ?? whole;
    const number = /^#x/i.test(code) ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return number <= 0x10ffff ? String.fromCodePoint(number) : whole;
  });

/** Empty for anything that is not text, such as a video. */
function readPlainText(bytes: Buffer): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  if (!utf16 && bytes.subarray(0, 8_000).includes(0)) return "";
  const read = (encoding: string, fatal = false) =>
    new TextDecoder(encoding, { fatal }).decode(bytes);
  if (utf16) return read("utf-16le");
  try {
    return read("utf-8", true);
  } catch {
    // Older exports, such as CSV from Excel.
    const text = read("windows-1252");
    // biome-ignore lint/suspicious/noControlCharactersInRegex: that is what tells text from data.
    return /[\x01-\x08\x0e-\x1f]/.test(text.slice(0, 8_000)) ? "" : text;
  }
}
