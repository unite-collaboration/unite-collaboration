import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** Browsers keep the icon of an installed app until its address changes, so that says what is in it. */
function icon(name: string, size: number) {
  const content = readFileSync(new URL(`./public/${name}`, import.meta.url));
  const version = createHash("sha256").update(content).digest("hex").slice(0, 8);
  return { src: `${name}?v=${version}`, sizes: `${size}x${size}`, type: "image/png" };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Keeps the app itself on the device. The data is the sync client's job.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "logo.png"],
      workbox: {
        importScripts: ["push.js"],
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//],
        // The editor has to be there offline as well.
        maximumFileSizeToCacheInBytes: 5_000_000,
        // Names of emojis in 30 languages.
        globIgnores: ["assets/??-*.js"],
        globPatterns: ["**/*.{js,css,html,woff2}"],
      },
      manifest: {
        name: "unite",
        short_name: "unite",
        display: "standalone",
        // The app goes up to the top of its window, see `index.css`.
        display_override: ["window-controls-overlay", "standalone"],
        start_url: "/",
        background_color: "#ffffff",
        theme_color: "#fafafa",
        icons: [
          icon("icon-192.png", 192),
          icon("icon-512.png", 512),
          { ...icon("icon-maskable.png", 512), purpose: "maskable" },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:3000", ws: true },
      "/.well-known": "http://127.0.0.1:3000",
    },
  },
});
