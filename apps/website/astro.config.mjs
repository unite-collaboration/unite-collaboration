import { fileURLToPath } from "node:url";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
  // Set it where the website is published, so that links to it can be complete.
  site: process.env.SITE_URL,
  server: { port: 4321 },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // The parts of the app are not copies: they are imported from where the app has them.
    resolve: {
      alias: { "@": fileURLToPath(new URL("../web/src", import.meta.url)) },
      dedupe: ["react", "react-dom"],
    },
    // Under one address with the documentation, as after `pnpm build:site`.
    server: { proxy: { "/docs": "http://localhost:4322" } },
  },
});
