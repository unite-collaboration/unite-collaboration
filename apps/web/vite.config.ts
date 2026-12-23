import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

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
        navigateFallbackDenylist: [/^\/api\//],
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
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy: { "/api": { target: "http://127.0.0.1:3000", ws: true } } },
});
