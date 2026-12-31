import { defineConfig, type PlaywrightTestConfig } from "@playwright/test";

type Use = NonNullable<PlaywrightTestConfig["use"]>;

/** The devices of `DESIGN.md`. A finger instead of a mouse makes everything larger, whatever the width. */
const device = (name: string, width: number, height: number, more: Use = {}) => ({
  name,
  use: {
    browserName: "chromium",
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    ...more,
  } satisfies Use,
});
const mouse: Use = { browserName: "chromium", hasTouch: false, isMobile: false };

/**
 * Looks at the pages of the app in every size, with the demo and its invented people: `pnpm looks`, after `pnpm build:site`.
 * It needs neither a Mac nor a database. What only the app for Apple devices has is tested in `apps/apple/UITests`.
 */
export default defineConfig({
  testDir: "looks",
  outputDir: "looks/results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: {
    baseURL: "http://localhost:3300",
    launchOptions: { executablePath: "/opt/pw-browsers/chromium" },
    locale: "en-GB",
    timezoneId: "Europe/Vienna",
  },
  webServer: {
    command: "node scripts/app-server.mjs",
    env: { PORT: "3300" },
    url: "http://localhost:3300/api/health",
  },
  projects: [
    device("small-phone", 320, 693),
    device("phone", 402, 874),
    device("phone-dark", 402, 874, { colorScheme: "dark" }),
    device("phone-across", 874, 402),
    device("tablet-upright", 834, 1210),
    device("tablet-across", 1210, 834),
    device("mac", 1280, 820, mouse),
    device("mac-dark", 1280, 820, { ...mouse, colorScheme: "dark" }),
  ],
});
