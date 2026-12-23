import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  server: { port: 4322 },
  integrations: [
    starlight({
      title: "unite docs",
      favicon: "/favicon.ico",
      logo: { src: "./src/assets/logo.png", alt: "" },
    }),
  ],
});
