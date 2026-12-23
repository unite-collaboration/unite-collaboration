/**
 * Makes a picture of a person small and square. Runs as a process of its own, because it comes from anywhere.
 *
 * No relative imports, see `Helper`.
 */
import sharp from "sharp";

const SIZE = 256;
const MAX_PIXELS = 100_000_000;

process.on("message", async (bytes: Uint8Array) => {
  try {
    const value = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 85 })
      .toBuffer();
    process.send?.({ ok: true, value });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());
