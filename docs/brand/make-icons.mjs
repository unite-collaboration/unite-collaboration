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

/** Almost white, with a breath of the four colours in the corners and a line of light that runs across like on glass. */
const light = (size, inset, radius) => {
  const side = size - 2 * inset;
  const shape = `x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${side * radius}"`;
  const at = (x, y) => `${inset + side * x} ${inset + side * y}`;
  const curve = `M${at(-0.02, 0.5)}C${at(0.3, 0.47)} ${at(0.72, 0.33)} ${at(1.02, 0.08)}`;
  const tint = (id, cx, cy, colour, opacity) =>
    `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r=".75"><stop stop-color="${colour}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;
  const tints = [
    ["violet", 0, 0, "#8b5cf6", 0.09],
    ["emerald", 1, 0, "#34d399", 0.09],
    ["rose", 0, 1, "#f43f5e", 0.055],
    ["amber", 1, 1, "#fbbf24", 0.08],
  ];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs>
      <linearGradient id="base" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#f9f8fc"/></linearGradient>
      ${tints.map((each) => tint(...each)).join("")}
      <linearGradient id="sheen" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".75"/></linearGradient>
      <linearGradient id="line"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/></linearGradient>
      <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dy="${size * 0.012}" stdDeviation="${size * 0.014}" flood-color="#1e1738" flood-opacity=".28"/></filter>
      <clipPath id="shape"><rect ${shape}/></clipPath>
    </defs>
    <rect ${shape} fill="url(#base)" ${inset ? 'filter="url(#shadow)"' : ""}/>
    ${tints.map(([id]) => `<rect ${shape} fill="url(#${id})"/>`).join("")}
    <g clip-path="url(#shape)">
      <path d="${curve}L${at(1.02, -0.02)}L${at(-0.02, -0.02)}Z" fill="url(#sheen)"/>
      <path d="${curve}" fill="none" stroke="url(#line)" stroke-width="${size * 0.007}"/>
      ${inset ? `<rect ${shape} fill="none" stroke="url(#edge)" stroke-width="${size * 0.012}"/>` : ""}
    </g>
    ${inset ? `<rect ${shape} fill="none" stroke="#1e1738" stroke-opacity=".1" stroke-width="${size * 0.002}"/>` : ""}
  </svg>`);
};

/** The shadow of the u: without it, the glass around it disappears on white. */
async function shadowOf(u, size) {
  const { width, height } = await sharp(u).metadata();
  const shape = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}">
    <defs><filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feColorMatrix values="0 0 0 0 .2  0 0 0 0 .13  0 0 0 0 .38  0 0 0 .3 0"/>
      <feGaussianBlur stdDeviation="${size * 0.016}"/>
    </filter></defs>
    <image filter="url(#shadow)" x="${(size - width) / 2}" y="${(size - height) / 2 + size * 0.016}" width="${width}" height="${height}" xlink:href="data:image/png;base64,${u.toString("base64")}"/>
  </svg>`;
  return sharp(Buffer.from(shape)).png().toBuffer();
}

async function icon(size, { inset = 0, radius = 0, share }) {
  const u = await scaled(size * share);
  return sharp(light(size, size * inset, radius))
    .composite([{ input: await shadowOf(u, size) }, { input: u, gravity: "centre" }])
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
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer(),
};
for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
  const shape = { inset: 0.098, radius: 0.225, share: 0.56 };
  files[apple(`AppIcon.appiconset/mac-${size}.png`)] = await icon(size, shape);
}
for (const [path, data] of Object.entries(files)) await writeFile(path, data);
