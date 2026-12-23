import { t } from "./i18n";

const SIZE = 512;

/** The middle of a picture, small enough to be sent, in Base64. */
export async function toPortrait(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error(t("This picture cannot be read. Try a JPEG or PNG."));
  });
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("This picture cannot be read. Try a JPEG or PNG."));
  context.imageSmoothingQuality = "high";
  const [left, top] = [(picture.width - side) / 2, (picture.height - side) / 2];
  context.drawImage(picture, left, top, side, side, 0, 0, SIZE, SIZE);
  picture.close();
  return canvas.toDataURL("image/png").replace(/^data:[^,]+,/, "");
}
