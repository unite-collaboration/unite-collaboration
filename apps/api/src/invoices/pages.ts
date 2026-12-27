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

process.on("message", async (bytes: Uint8Array) => {
  try {
    process.send?.({ ok: true, value: await draw(bytes) });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());

async function draw(bytes: Uint8Array): Promise<Buffer[]> {
  const library = await PDFiumLibrary.init();
  const document = await library.loadDocument(Buffer.from(bytes));
  const pages: Buffer[] = [];
  for (const page of document.pages()) {
    if (pages.length === MAX_PAGES) break;
    const { data, width, height } = await page.render({ scale: DPI / 72, render: "bitmap" });
    const image = sharp(data, { raw: { width, height, channels: 4 } });
    pages.push(await image.webp({ quality: 85 }).toBuffer());
  }
  document.destroy();
  library.destroy();
  return pages;
}
