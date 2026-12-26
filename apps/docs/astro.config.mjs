import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import linksValidator from "starlight-links-validator";

const repository = "https://github.com/unite-collaboration/unite-collaboration";

export default defineConfig({
  // Set it where the website is published, so that links to it can be complete.
  site: process.env.SITE_URL,
  // Next to the website, see `pnpm build:site`.
  base: "/docs",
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
      // The build fails if a link leads nowhere. "/" is the website.
      plugins: [linksValidator({ exclude: ["/"] })],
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
            "using/contacts",
            "using/documents",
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
        { label: "Agents", items: ["agents/claude", "agents/connect", "agents/import"] },
        {
          label: "Self-hosting",
          items: [
            "self-hosting/install",
            "self-hosting/google",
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
            "reference/http-api",
          ],
        },
        {
          label: "Development",
          items: [
            "development/setup",
            "development/architecture",
            "development/sync",
            "development/adding-a-field",
            "development/apps",
          ],
        },
      ],
    }),
  ],
});
