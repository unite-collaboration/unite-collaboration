import { glob, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import linksValidator from "starlight-links-validator";

/** Set it if the website is not at the top of its address, as at GitHub: `/unite-collaboration`. */
const base = (process.env.SITE_BASE ?? "").replace(/\/$/, "");

/** Links are written as if the website was at the top of its address. If it is not, they are completed at the very end. */
const completeLinks = {
  name: "unite:links",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      if (!base) return;
      for await (const file of glob("**/*.html", { cwd: fileURLToPath(dir) })) {
        const path = new URL(file, dir);
        const page = await readFile(path, "utf8");
        const link = /(<a[^>]* href=")(?=\/(?!\/))/g;
        await writeFile(
          path,
          page.replace(link, (start, _, at) =>
            page.startsWith(`${base}/`, at + start.length) ? start : start + base,
          ),
        );
      }
    },
  },
};

const repository = "https://github.com/unite-collaboration/unite-collaboration";

export default defineConfig({
  // Set it where the website is published, so that links to it can be complete.
  site: process.env.SITE_URL,
  // Next to the website, see `pnpm build:site`.
  base: `${base}/docs`,
  server: { port: 4322 },
  integrations: [
    starlight({
      title: "unite",
      description: "Documentation of unite, the open source workspace for people and agents.",
      favicon: "/favicon.ico",
      social: [{ icon: "github", label: "GitHub", href: repository }],
      editLink: { baseUrl: `${repository}/edit/main/apps/docs/` },
      customCss: [
        "@fontsource-variable/inter",
        "@fontsource-variable/syne",
        "./src/styles/theme.css",
      ],
      components: {
        SiteTitle: "./src/components/SiteTitle.astro",
        ThemeProvider: "./src/components/ThemeProvider.astro",
        ThemeSelect: "./src/components/ThemeSelect.astro",
      },
      expressiveCode: {
        themes: ["github-dark-default", "github-light-default"],
        styleOverrides: { borderRadius: "0.625rem", frames: { shadowColor: "transparent" } },
      },
      // The build fails if a link leads nowhere. Everything outside of `/docs` is the website.
      plugins: base ? [] : [linksValidator({ exclude: ["/", "/demo/", "/compare/"] })],
      sidebar: [
        {
          label: "Start",
          items: ["start/what-is-unite", "start/quick-start", "start/first-steps"],
        },
        {
          label: "Using unite",
          items: [
            "using/tasks-and-lists",
            "using/meetings",
            "using/automations",
            "using/contacts",
            "using/documents",
            "using/assets",
            "using/goals-and-ideas",
            "using/comments-and-inbox",
            "using/conversations",
            "using/money",
            "using/files-and-search",
            "using/offline",
            "using/apps",
            "using/history-and-trash",
          ],
        },
        {
          label: "Agents",
          items: [
            "agents/claude",
            "agents/other-providers",
            "agents/connect",
            "agents/import",
            "agents/templates",
          ],
        },
        {
          label: "Self-hosting",
          items: [
            "self-hosting/install",
            "self-hosting/sign-in",
            "self-hosting/google",
            "self-hosting/microsoft",
            "self-hosting/openid",
            "self-hosting/people",
            "self-hosting/devices",
            "self-hosting/update",
            "self-hosting/backup",
            "self-hosting/troubleshooting",
          ],
        },
        {
          label: "Reference",
          items: [
            "reference/configuration",
            "reference/commands",
            "reference/mcp-tools",
            "reference/records",
          ],
        },
      ],
    }),
    completeLinks,
  ],
});
