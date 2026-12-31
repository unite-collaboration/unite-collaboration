import { expect, type Page, test } from "@playwright/test";

/** What is looked at, by its name in the pictures. The addresses are those of `src/demo/whole.tsx`. */
const pages = {
  today: "at=/today",
  inbox: "at=/inbox",
  messages: "at=/messages",
  tasks: "at=/tasks?who=all",
  days: "at=/tasks?view=days%26who=all",
  projects: "at=/projects",
  project: "show=project",
  goal: "show=goal",
  meeting: "show=meeting",
  transcript: "show=meeting&part=transcript",
  automations: "at=/automations",
  documents: "at=/documents",
  assets: "at=/assets",
  templates: "at=/templates",
  asset: "show=asset",
  document: "show=document",
  companies: "at=/companies",
  contact: "show=contact",
  opportunities: "at=/opportunities",
  opportunity: "show=opportunity",
  proposal: "show=proposal",
  invoice: "show=invoice",
  finances: "at=/finances",
  income: "at=/income",
  expenses: "at=/expenses",
  categories: "at=/settings/categories",
  idea: "show=idea",
};

/** Opens a page of the demo, and notes everything that goes wrong in it. */
async function open(page: Page, address: string) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(`/demo/?${address}&do=still`);
  await expect(page.locator("h1").first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  return problems;
}

/** How far the page goes beyond its right edge. Boards and tables may scroll in themselves, a page never does. */
const beyond = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [name, address] of Object.entries(pages)) {
  test(name, async ({ page }, { project }) => {
    const problems = await open(page, address);
    await page.screenshot({ path: `looks/pictures/${project.name}/${name}.png` });
    expect(await beyond(page), "It scrolls sideways").toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

test("large text", async ({ page }, { project }) => {
  test.skip(!project.use.hasTouch, "Only a device with a finger says how large text should be");
  for (const name of [
    "today",
    "tasks",
    "meeting",
    "invoice",
    "finances",
    "categories",
    "assets",
    "asset",
  ] as const) {
    await open(page, pages[name]);
    await page.evaluate(() => document.documentElement.style.setProperty("--system-text", "30px"));
    await page.screenshot({ path: `looks/pictures/${project.name}/large-${name}.png` });
    expect(await beyond(page), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});
