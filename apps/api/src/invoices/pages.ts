/**
 * Draws the pages of a PDF as pictures. Runs as a process of its own, because it takes a while and the library does not
 * always give its memory back.
 *
 * No relative imports, see `Helper`.
 */
import { PDFiumLibrary } from "@hyzyla/pdfium";
import sharp from "sharp";

const DPI = 150;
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

/** With a `size`, only the first page, and not larger than that. */
async function draw(bytes: Uint8Array, size?: number): Promise<Buffer[]> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(Buffer.from(bytes));
  const pages: Buffer[] = [];
  for (const page of document.pages()) {
    if (pages.length === (size ? 1 : MAX_PAGES)) break;
    const { data, width, height } = await page.render({ scale: DPI / 72, render: "bitmap" });
    const image = sharp(data, { raw: { width, height, channels: 4 } });
    if (size) image.resize({ width: size, height: size, fit: "inside", withoutEnlargement: true });
    pages.push(await image.webp({ quality: 85 }).toBuffer());
  }
  document.destroy();
  library.destroy();
  return pages;
}
