/**
 * Fetches the pictures of the app for the website and the docs: `pnpm --filter @unite/website shots`, or with the names of some of them,
 * such as `mac-tasks`. What is on them is in `shots.json`. `cards` makes the pictures for sharing a page, `readme` those of the README.
 * These two need Playwright, which is not installed with the rest because nothing else here uses it, and the website has to run (`pnpm dev`).
 */
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import shots from "./shots.json" with { type: "json" };

const SITE = process.env.SITE ?? "http://localhost:4321";
const folder = fileURLToPath(new URL("../src/assets/shots/", import.meta.url));

/**
 * The app itself is photographed at GitHub, in its real window and with the real tabs, see `.github/workflows/pictures.yml`. This fetches
 * the pictures from there. They are large, so nothing but what is needed gets into the repository.
 */
async function fetchPictures(names) {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: root,
      maxBuffer: 1 << 28,
      stdio: ["ignore", "pipe", "inherit"],
    });
  git("fetch", "--quiet", "--depth", "1", "origin", "app-pictures");
  const there = `${git("ls-tree", "--name-only", "FETCH_HEAD")}`.split("\n");
  for (const [device, all] of Object.entries(shots)) {
    for (const page of Object.keys(all)) {
      const id = `${device}-${page}`;
      if (names.length && !names.includes(id)) continue;
      for (const theme of ["light", "dark"]) {
        const file = `${id}-${theme}`;
        if (!there.includes(`${file}.png`)) {
          console.error(`There is no picture of ${file}`);
          continue;
        }
        // An iPad says in the file that it was held across.
        await sharp(git("show", `FETCH_HEAD:${file}.png`))
          .rotate()
          .webp({ quality: 86 })
          .toFile(`${folder}${file}.webp`);
      }
    }
  }
}

const wanted = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const names = wanted.filter((name) => !["cards", "readme"].includes(name));
if (names.length || !wanted.length) await fetchPictures(names);
const isDrawing = names.length < wanted.length;
const { chromium } = isDrawing ? createRequire(import.meta.url)("playwright") : {};
const browser = await chromium?.launch();

if (wanted.includes("cards")) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.goto(`${SITE}/cards`, { waitUntil: "networkidle" });
  const to = fileURLToPath(new URL("../public/cards/", import.meta.url));
  await mkdir(to, { recursive: true });
  for (const card of await page.locator("[data-card]").all()) {
    const picture = await card.screenshot();
    await sharp(picture)
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(`${to}${await card.getAttribute("data-card")}.jpg`);
  }
}

if (wanted.includes("readme")) {
  const to = fileURLToPath(new URL("../../../docs/brand/readme/", import.meta.url));
  await mkdir(to, { recursive: true });
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    await page.goto(`${SITE}/readme`, { waitUntil: "networkidle" });
    for (const each of await page.locator("[data-picture]").all()) {
      await each.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2_000);
      await sharp(await each.screenshot({ omitBackground: true }))
        .webp({ quality: 84 })
        .toFile(`${to}${await each.getAttribute("data-picture")}-${theme}.webp`);
    }
  }
}

await browser?.close();
