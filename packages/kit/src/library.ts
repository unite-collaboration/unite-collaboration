import { readFile } from "node:fs/promises";
import type { DesignManifest, TemplateManifest } from "./engine/draw.js";

/*
 * What unite itself draws an invoice and a proposal with as long as nobody has chosen a template for them. Nobody sees it as a
 * template: a workspace starts without any. `scripts/precompile.mjs` makes it when unite is built. Files are named by their release.
 */

export interface LibraryTemplate {
  /** Such as plain/invoice. */
  key: string;
  hash: string;
  design: string;
  designHash: string;
}
export interface LibraryDesign {
  key: string;
  hash: string;
}
export interface LibraryIndex {
  designs: LibraryDesign[];
  templates: LibraryTemplate[];
}

const folder = new URL("./library/", import.meta.url);
let index: Promise<LibraryIndex> | undefined;
export const libraryIndex = (): Promise<LibraryIndex> => {
  index ??= readFile(new URL("index.json", folder), "utf8").then(JSON.parse);
  return index;
};

export interface LibraryRelease {
  manifest: TemplateManifest | DesignManifest;
  source: Buffer;
  /** See `freeze`. */
  compiled: Buffer;
  preview: Buffer;
}
export async function libraryRelease(hash: string): Promise<LibraryRelease> {
  const read = (name: string) => readFile(new URL(`${hash}.${name}`, folder));
  const [manifest, source, compiled, preview] = await Promise.all([
    read("json"),
    read("zip"),
    read("gz"),
    read("webp"),
  ]);
  return { manifest: JSON.parse(manifest.toString()), source, compiled, preview };
}
/** How to make a template or a design system, with the types of the whole kit. */
export const libraryGuide = () => readFile(new URL("guide.md", folder), "utf8");
