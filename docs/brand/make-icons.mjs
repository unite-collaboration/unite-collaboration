// Makes every icon out of `mark.png`: node docs/brand/make-icons.mjs
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const sharp = createRequire(new URL("../../apps/api/package.json", import.meta.url))("sharp");
const here = (path) => new URL(path, import.meta.url).pathname;
const web = (name) => here(`../../apps/web/public/${name}`);
const website = (name) => here(`../../apps/website/public/${name}`);
const apple = (name) => here(`../../apps/apple/Assets.xcassets/${name}`);
const docs = (name) => here(`../../apps/docs/${name}`);

// Without what is empty around it, so that the middle of the file is the middle of the u.
const mark = await sharp(here("mark.png")).trim().png().toBuffer();
const scaled = (size) => sharp(mark).resize(Math.round(size)).png().toBuffer();

/** Night, so that the glass around the u and its bubbles stand out. */
const night = (size, inset, radius) => {
  const side = size - 2 * inset;
  const shape = `x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${side * radius}"`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs>
      <linearGradient id="night" x2="0" y2="1"><stop stop-color="#33275f"/><stop offset="1" stop-color="#130d29"/></linearGradient>
      <radialGradient id="glow" cy=".56" r=".55"><stop stop-color="#7c5cff" stop-opacity=".45"/><stop offset="1" stop-color="#7c5cff" stop-opacity="0"/></radialGradient>
      <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".35"/><stop offset=".4" stop-color="#fff" stop-opacity=".06"/></linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dy="${size * 0.012}" stdDeviation="${size * 0.014}" flood-opacity=".3"/></filter>
    </defs>
    <rect ${shape} fill="url(#night)" ${inset ? 'filter="url(#shadow)"' : ""}/>
    <rect ${shape} fill="url(#glow)"/>
    ${inset ? `<rect ${shape} fill="none" stroke="url(#edge)" stroke-width="${size * 0.004}"/>` : ""}
  </svg>`);
};

async function icon(size, { inset = 0, radius = 0, share }) {
  const u = await scaled(size * share);
  return sharp(night(size, size * inset, radius))
    .composite([{ input: u, gravity: "centre" }])
    .png()
    .toBuffer();
}

/** An .ico is a list of pictures, and may contain PNG. */
function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let offset = head.length;
  pictures.forEach(({ size, data }, index) => {
    const at = 6 + 16 * index;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pictures.map(({ data }) => data)]);
}

const onMac = { inset: 0.0977, radius: 0.2237, share: 0.61 };
const small = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, data: await scaled(size) })),
);
const files = {
  [here("app-icon.png")]: await icon(1024, onMac),
  [web("icon-512.png")]: await icon(512, onMac),
  [web("icon-192.png")]: await icon(192, onMac),
  // Phones cut the shape themselves.
  [web("icon-180.png")]: await icon(180, { share: 0.72 }),
  [web("icon-maskable.png")]: await icon(512, { share: 0.68 }),
  [web("logo.png")]: await scaled(384),
  [web("favicon.ico")]: ico(small),
  [website("logo.png")]: await scaled(192),
  [website("favicon.ico")]: ico(small),
  [docs("src/assets/logo.png")]: await scaled(192),
  [docs("public/favicon.ico")]: ico(small),
  [apple("Mark.imageset/mark.png")]: await scaled(384),
  // The system cuts the shape on phones, but not on a Mac. Phones refuse an icon that lets something through.
  [apple("AppIcon.appiconset/ios.png")]: await sharp(await icon(1024, { share: 0.68 }))
    .flatten({ background: "#130d29" })
    .png()
    .toBuffer(),
};
for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
  const shape = { inset: 0.098, radius: 0.225, share: 0.56 };
  files[apple(`AppIcon.appiconset/mac-${size}.png`)] = await icon(size, shape);
}
for (const [path, data] of Object.entries(files)) await writeFile(path, data);
