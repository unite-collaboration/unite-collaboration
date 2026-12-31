import { build } from "esbuild";

// All that runs in the machine next to a template, in one file, see `src/sandbox.ts`.
await build({
  entryPoints: ["src/sandbox.ts"],
  outfile: "dist/sandbox.bundle.js",
  bundle: true,
  minify: true,
  format: "esm",
  platform: "neutral",
  mainFields: ["module", "main"],
  target: "es2022",
  charset: "utf8",
  define: { "process.env.NODE_ENV": '"production"' },
});
