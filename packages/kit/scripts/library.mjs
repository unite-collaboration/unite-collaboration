import { readdirSync, readFileSync } from "node:fs";

const root = new URL("../library/", import.meta.url);
export const designs = ["plain", "feuilleton"];

/** Everything that belongs to a design system, but not its templates. */
export function designFiles(design) {
  const base = new URL(`${design}/`, root);
  const files = {};
  for (const path of readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (!path.isFile()) continue;
    const name = `${path.parentPath}/${path.name}`.replace(/\/+/g, "/").slice(base.pathname.length);
    if (/^(templates\/|tsconfig\.json$)/.test(name)) continue;
    files[name] = readFileSync(new URL(name, base));
  }
  return files;
}
export const templatesOf = (design) =>
  readdirSync(new URL(`${design}/templates/`, root))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => name.slice(0, -4))
    .sort();
/** One file is a whole template. */
export const templateFiles = (design, template) => ({
  "index.tsx": readFileSync(new URL(`${design}/templates/${template}.tsx`, root)),
});

/** All that unite itself needs, so that an invoice and a proposal have a PDF before anybody has made a template. */
export const builtIn = ["plain/invoice", "plain/proposal"];
