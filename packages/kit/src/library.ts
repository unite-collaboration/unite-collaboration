import { readFile } from "node:fs/promises";
import type { DesignManifest, TemplateManifest } from "./engine/draw.js";

/*
 * The design systems and templates that come with unite, ready to be used: `scripts/precompile.mjs` makes them when unite is
 * built. Files are named by their release.
 */

export interface LibraryTemplate {
  /** Such as plain/invoice. */
  key: string;
  hash: string;
  design: string;
  designHash: string;
  /** There from the first day. Everything else is one click away. */
  isStarter: boolean;
  name: TemplateManifest["name"];
  description: TemplateManifest["description"];
  records: TemplateManifest["records"];
  needsRecord: boolean;
  prints?: TemplateManifest["prints"];
}
export interface LibraryDesign {
  key: string;
  hash: string;
  name: string;
  description: string;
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
export const libraryPreview = (hash: string) => readFile(new URL(`${hash}.webp`, folder));
/** How to make a template or a design system, with the types of the whole kit. */
export const libraryGuide = () => readFile(new URL("guide.md", folder), "utf8");
