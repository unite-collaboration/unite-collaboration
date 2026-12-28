/**
 * Takes the pictures of the app for the website and the docs, from the demo: `pnpm --filter @unite/website shots`, or with the
 * names of some of them. It needs Playwright, which is not installed with the rest because nothing else here uses it.
 * `cards` are the pictures for sharing a page, `readme` those of the README. The website has to run (`pnpm dev`), or be built and served: then say where, with `SITE=http://localhost:4400`.
 */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const { chromium } = createRequire(import.meta.url)("playwright");
const SITE = process.env.SITE ?? "http://localhost:4321";
const folder = fileURLToPath(new URL("../src/assets/shots/", import.meta.url));

/** Always the same Thursday, so that a picture changes only if the app does. */
const NOW = new Date("2026-10-15T10:24:00");

const devices = {
  mac: { viewport: { width: 1280, height: 800 }, in: "mac" },
  ipad: { viewport: { width: 1210, height: 834 }, hasTouch: true, in: "ipad" },
  iphone: { viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, in: "phone" },
};

const press =
  (name, role = "button") =>
  (page) =>
    page.getByRole(role, { name }).first().click();
const search = async (page) => {
  await page.keyboard.press("ControlOrMeta+k");
  await page.waitForTimeout(500);
  await page.keyboard.type("programme", { delay: 40 });
};
const conversation = press(/Studio/, "link");

/** What the app answers while it records, see `lib/recorder.ts`. In a browser, there is nobody to ask. */
const recorder = () => {
  const state = {
    model: { state: "ready", progress: 1 },
    isBusy: false,
    waiting: [],
    done: [],
  };
  const start = (meetingId) => {
    state.recording = {
      id: "11111111-1111-4111-8111-111111111111",
      meetingId,
      phase: "recording",
      seconds: 754,
      isOnline: false,
      isDeaf: false,
      isInterrupted: false,
    };
    setTimeout(() => dispatchEvent(new CustomEvent("unite:recorder", { detail: { ...state } })));
    return true;
  };
  const uniteRecorder = {
    postMessage: async (text) => {
      const { action, meetingId } = JSON.parse(text);
      if (action === "start") start(meetingId);
      return JSON.stringify(action === "state" ? state : true);
    },
  };
  window.webkit = { messageHandlers: { uniteRecorder } };
};
const record = press("Record");

/** Name, address in the demo, and what to do there first. */
const shots = {
  mac: [
    ["today", "at=/today"],
    ["tasks", "at=/tasks?who=all"],
    ["days", "at=/tasks?view=days%26who=all"],
    ["projects", "at=/projects"],
    ["project", "show=project"],
    ["goal", "show=goal"],
    ["meeting", "show=meeting"],
    ["transcript", "show=meeting&part=transcript"],
    ["documents", "at=/documents"],
    ["document", "show=document"],
    ["opportunities", "at=/opportunities"],
    ["opportunity", "show=opportunity"],
    ["proposal", "show=proposal"],
    ["invoice", "show=invoice"],
    ["company", "show=company"],
    ["finances", "at=/finances"],
    ["income", "at=/income"],
    ["idea", "show=idea"],
    ["messages", "at=/messages", conversation],
    ["inbox", "at=/inbox"],
    ["search", "at=/today", search],
  ],
  ipad: [
    ["tasks", "at=/tasks?who=all"],
    ["document", "show=document"],
    ["finances", "at=/finances"],
    ["opportunities", "at=/opportunities"],
  ],
  iphone: [
    ["today", "at=/today"],
    ["tasks", "at=/tasks?view=days%26who=all"],
    ["content", "at=/content"],
    ["meeting", "show=meeting"],
    ["transcript", "show=meeting&part=transcript"],
    ["document", "show=document"],
    ["finances", "at=/finances"],
    ["messages", "at=/messages", conversation],
    ["recording", "show=talk", record],
  ],
};

const wanted = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const browser = await chromium.launch();
const jobs = Object.entries(shots).flatMap(([device, all]) =>
  all.flatMap(([name, address, act]) =>
    ["light", "dark"].map((theme) => ({ device, name, address, act, theme })),
  ),
);

async function take({ device, name, address, act, theme }) {
  const id = `${device}-${name}`;
  if (wanted.length && !wanted.includes(id)) return;
  const { in: place, ...options } = devices[device];
  const context = await browser.newContext({
    ...options,
    deviceScaleFactor: 2,
    colorScheme: theme,
    timezoneId: "Europe/Vienna",
    locale: "en-GB",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error(id, error.message));
  await page.clock.install({ time: NOW });
  if (name === "recording") await page.addInitScript(recorder);
  await page.goto(`${SITE}/demo/?${address.replace("?", "%3F")}&in=${place}`);
  await page.locator("h1, [data-slot=sidebar]").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3_000);
  await act?.(page);
  await page.waitForTimeout(1_500);
  // Nothing that only says where the mouse or the cursor is.
  await page.addStyleTag({ content: "* { caret-color: transparent !important }" });
  await sharp(await page.screenshot())
    .webp({ quality: 86 })
    .toFile(`${folder}${id}-${theme}.webp`);
  await context.close();
}

if (wanted.includes("cards")) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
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

const queue = [...jobs];
const work = async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    await take(job).catch((error) => console.error(job.device, job.name, job.theme, error.message));
  }
};
await Promise.all(Array.from({ length: 6 }, work));
await browser.close();
