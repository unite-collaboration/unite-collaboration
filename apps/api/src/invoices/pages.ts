/**
 * Draws the pages of a PDF as pictures. Runs as a process of its own, because it takes a while and the library does not
 * always give its memory back.
 *
 * No relative imports, see `Helper`.
 */
import { createHash } from "node:crypto";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import sharp from "sharp";

const DPI = 150;
/** Slides are wide, and nobody sees more than that. */
const MAX_WIDTH = 1600;
/** While somebody writes, only the page they change looks different: the others need not be packed again. */
const KEPT = 60;
const packed = new Map<string, Promise<Buffer>>();
/** Whoever wants to read more than that opens the file. */
const MAX_PAGES = 30;

process.on("message", async (job: { content: Uint8Array; size?: number }) => {
  try {
    process.send?.({ ok: true, value: await draw(job.content, job.size) });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());

function pack(image: { data: Uint8Array; width: number; height: number }, size?: number) {
  const { data, width, height } = image;
  const key = createHash("sha1").update(`${width},${size}`).update(data).digest("base64");
  const known = packed.get(key);
  packed.delete(key);
  const picture = sharp(data, { raw: { width, height, channels: 4 } });
  if (size) picture.resize({ width: size, height: size, fit: "inside", withoutEnlargement: true });
  // Less effort makes it a little larger, and three times as fast.
  const result = known ?? picture.webp({ quality: 85, effort: 1 }).toBuffer();
  packed.set(key, result);
  const [oldest] = packed.keys();
  if (packed.size > KEPT && oldest) packed.delete(oldest);
  return result;
}

/** With a `size`, only the first page, and not larger than that. */
async function draw(bytes: Uint8Array, size?: number): Promise<Buffer[]> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(Buffer.from(bytes));
  const pages: Promise<Buffer>[] = [];
  for (const page of document.pages()) {
    if (pages.length === (size ? 1 : MAX_PAGES)) break;
    const { originalWidth } = page.getOriginalSize();
    const scale = Math.min(DPI / 72, MAX_WIDTH / originalWidth);
    pages.push(pack(await page.render({ scale, render: "bitmap" }), size));
  }
  document.destroy();
  library.destroy();
  return Promise.all(pages);
}
