import { createHash } from "node:crypto";
import { type Unzipped, unzipSync, type Zippable, zipSync } from "fflate";

/** What somebody has uploaded is not in order. The message is for them, and says what to do. */
export class PackageError extends Error {}

export type Files = Record<string, Uint8Array>;

export const MAX_ZIP_BYTES = 10 * 1024 * 1024;
const MAX_BYTES = 30 * 1024 * 1024;
const MAX_FILES = 300;
/** What computers add by themselves, and what belongs to working on it. */
const IGNORED =
  /(^|\/)(__MACOSX|node_modules|\.[^/]*|Thumbs\.db|package-lock\.json|pnpm-lock\.yaml)(\/|$)/;
const PATH = /^[\p{L}\p{N}_@ ().+-]+(\/[\p{L}\p{N}_@ ().+-]+)*$/u;

/** Opens a ZIP without writing anything anywhere, and never takes more than it says. */
export function unpack(zip: Uint8Array): Files {
  if (zip.length > MAX_ZIP_BYTES)
    throw new PackageError(`The ZIP is too large. It can have ${MAX_ZIP_BYTES / 1024 / 1024} MB`);
  let [count, size] = [0, 0];
  let found: Unzipped;
  try {
    found = unzipSync(zip, {
      filter: ({ name, size: packed, originalSize, compression }) => {
        if (name.endsWith("/") || IGNORED.test(name)) return false;
        count += 1;
        // Without compression, both are the same, and what is copied is the first.
        if (compression === 0 && packed !== originalSize)
          throw new PackageError("This is not a ZIP file, or it is damaged");
        size += Math.max(packed, originalSize);
        if (count > MAX_FILES)
          throw new PackageError(`There are more than ${MAX_FILES} files in it`);
        if (size > MAX_BYTES) throw new PackageError("Unpacked, it is too large");
        return true;
      },
    });
  } catch (error) {
    if (error instanceof PackageError) throw error;
    throw new PackageError("This is not a ZIP file, or it is damaged");
  }
  return checkFiles(found);
}

/** Takes the folder off that everything is in, and refuses names that lead elsewhere. */
export function checkFiles(given: Files): Files {
  const names = Object.keys(given).filter((name) => !IGNORED.test(name));
  if (!names.length) throw new PackageError("There is nothing in it");
  if (names.length > MAX_FILES)
    throw new PackageError(`There are more than ${MAX_FILES} files in it`);
  const [top = ""] = names[0]?.split("/") ?? [];
  const isInside =
    !names.includes("index.tsx") && names.every((name) => name.startsWith(`${top}/`));
  const files = new Map<string, Uint8Array>();
  let size = 0;
  for (const name of names.sort()) {
    const path = isInside ? name.slice(top.length + 1) : name;
    if (!PATH.test(path) || path.split("/").some((part) => /^\.+$/.test(part)) || path.length > 200)
      throw new PackageError(`The name of this file cannot be used: ${name.slice(0, 200)}`);
    const content = given[name] as Uint8Array;
    size += content.length;
    if (size > MAX_BYTES) throw new PackageError("Unpacked, it is too large");
    files.set(path, content);
  }
  if (!files.has("index.tsx"))
    throw new PackageError("There has to be an index.tsx at the top of it");
  return Object.fromEntries(files);
}

/** 1980, the first day a ZIP can name. The same files always give the same ZIP, and so the same name. */
const THEN = "1980-01-02T00:00:00";
export function pack(files: Files): { zip: Buffer; hash: string } {
  const entries: Zippable = {};
  for (const path of Object.keys(files).sort()) {
    entries[path] = [files[path] as Uint8Array, { mtime: THEN, level: 6 }];
  }
  const zip = Buffer.from(zipSync(entries));
  return { zip, hash: createHash("sha256").update(zip).digest("hex") };
}

/**
 * The name of a release. A template belongs to one design system, so the same files checked with another release of it are
 * something else.
 */
export const releaseHash = (kind: string, filesHash: string, designHash = "") =>
  createHash("sha256").update([kind, filesHash, designHash].join(":")).digest("hex");
