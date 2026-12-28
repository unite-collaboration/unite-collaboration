import { fileURLToPath } from "node:url";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

/** Set it if the website is not at the top of its address, as at GitHub: `/unite-collaboration`. */
const base = (process.env.SITE_BASE ?? "").replace(/\/$/, "");

/** The app is always at the top of its address, and looks for its logo there. */
const logoOfApp = {
  name: "unite:logo",
  transform: (code, id) =>
    id.endsWith("/components/logo.tsx") ? code.replace("/logo.png", `${base}/logo.png`) : undefined,
};

/** The pictures for sharing and for the README are drawn on pages that nobody else needs, see `src/cards`. */
const cards = {
  name: "unite:cards",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command !== "dev") return;
      injectRoute({ pattern: "/cards", entrypoint: "./src/cards/cards.astro" });
      injectRoute({ pattern: "/readme", entrypoint: "./src/cards/readme.astro" });
    },
  },
};

export default defineConfig({
  // Set it where the website is published, so that links to it can be complete.
  site: process.env.SITE_URL,
  base: base || "/",
  devToolbar: { enabled: false },
  server: { port: 4321 },
  integrations: [react(), cards],
  vite: {
    plugins: [tailwindcss(), logoOfApp],
    // The parts of the app are not copies: they are imported from where the app has them.
    resolve: {
      alias: { "@": fileURLToPath(new URL("../web/src", import.meta.url)) },
      dedupe: ["react", "react-dom"],
    },
    // Under one address with the documentation, as after `pnpm build:site`.
    server: { proxy: { "/docs": "http://localhost:4322" } },
  },
});
