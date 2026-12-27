import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const inPublic = (name: string) => readFileSync(new URL(`./public/${name}`, import.meta.url));

/** Nothing in a script may look like the end of it. */
const inScript = (code: string) => code.replace(/<(?=\/script|!--)/gi, "\\x3C");

/**
 * The whole app in one file, `offline.html`. The apps for Apple devices keep it for when the server cannot be reached: WebKit
 * gives them no service worker, and lets a page of the server load nothing from the app.
 */
function oneFile(): Plugin {
  return {
    name: "unite:one-file",
    enforce: "post",
    transform(code, id) {
      if (!id.endsWith("/components/logo.tsx")) return;
      const logo = `data:image/png;base64,${inPublic("logo.png").toString("base64")}`;
      return { code: code.replace("/logo.png", logo), map: null };
    },
    generateBundle: {
      // Vite completes the code only at the very end.
      order: "post",
      handler(_options, bundle) {
        const files = Object.values(bundle);
        const chunks = files.filter((file) => file.type === "chunk");
        const assets = files.filter((file) => file.type === "asset");
        const page = assets.find((file) => file.fileName === "index.html");
        const [main] = chunks;
        const others = assets.filter((file) => file !== page && !file.fileName.endsWith(".css"));
        if (!page || !main || chunks.length > 1 || others.length > 0) {
          const names = files.map((file) => file.fileName).join(", ");
          throw new Error(`The offline page has to be one file, but there are: ${names}`);
        }
        if (main.code.includes("__VITE_")) throw new Error("The offline page is not complete");
        const styles = assets
          .filter((file) => file !== page)
          .map((file) => String(file.source))
          .join("\n");
        const scripts = ["language.js", "theme.js", "titlebar.js"].map((name) =>
          inScript(inPublic(name).toString()),
        );
        const app = inScript(main.code);
        const hashes = [...scripts, app].map(
          (code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
        );
        // The same as `CONTENT_POLICY` of the server, except that only these scripts may run, and the fonts are in here.
        const policy = [
          "default-src 'self'",
          `script-src ${hashes.join(" ")}`,
          "style-src 'self' 'unsafe-inline'",
          "font-src data:",
          "img-src 'self' blob: data: https:",
          "media-src 'self' blob: https:",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'self'",
        ].join("; ");
        const head = [
          '<meta charset="utf-8" />',
          // The apps look for it, so that they never keep anything else.
          '<meta name="unite-offline" content="1" />',
          `<meta http-equiv="Content-Security-Policy" content="${policy}" />`,
          ...(String(page.source).match(/<meta name[^>]*>/g) ?? []),
          "<title>unite</title>",
          ...scripts.map((code) => `<script>${code}</script>`),
          `<style>${styles}</style>`,
        ].join("\n");
        for (const name of Object.keys(bundle)) delete bundle[name];
        this.emitFile({
          type: "asset",
          fileName: "offline.html",
          source: `<!doctype html>\n<html lang="en">\n<head>\n${head}\n</head>\n<body>\n<div id="root"></div>\n<script type="module">${app}</script>\n</body>\n</html>\n`,
        });
      },
    },
  };
}

/** The names of emojis are there in 30 languages. unite speaks two of them. */
function fewerLanguages(): Plugin {
  return {
    name: "unite:fewer-languages",
    enforce: "pre",
    async resolveId(source, importer) {
      const language = /^\.\/([a-z]{2}(?:-[a-z]+)?)-[\w-]{8}\.js$/.exec(source)?.[1];
      if (!language || !importer?.endsWith("/emoji-data.js")) return;
      return ["en", "de"].includes(language) ? undefined : "\0no-emojis";
    },
    load: (id) => (id === "\0no-emojis" ? "export default ''" : undefined),
  };
}

export default defineConfig({
  plugins: [fewerLanguages(), react(), tailwindcss(), oneFile()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Next to the app itself, which is built first.
  build: {
    emptyOutDir: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    chunkSizeWarningLimit: 6000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
