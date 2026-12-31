import type { EntityData, EntityDataByType } from "./entities.js";

/*
 * An asset is what a template makes of a config: a proposal, an invitation, a deck. The template and the design system it
 * belongs to are uploaded as code, see `packages/kit`, and every upload is a release with a name of its own that never changes.
 */

/** What a config can be made of: anything JSON knows. What of it a template takes is in its schema. */
export type Json = string | number | boolean | null | Json[] | { [name: string]: Json };
export type AssetConfig = Record<string, Json>;

/** In letters of JSON. A deck of fifty slides has some twenty thousand. */
export const MAX_CONFIG_LENGTH = 300_000;
const MAX_DEPTH = 24;

/** The same value without what no database can store, or undefined if it is no JSON or goes too deep. */
export function cleanJson(
  value: unknown,
  cleanText: (text: string) => string,
  depth = 0,
): Json | undefined {
  if (typeof value === "string") return cleanText(value);
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "object" || depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) {
    const all = value.map((each) => cleanJson(each, cleanText, depth + 1));
    return all.includes(undefined) ? undefined : (all as Json[]);
  }
  const entries: [string, Json][] = [];
  for (const [name, each] of Object.entries(value)) {
    const clean = cleanJson(each, cleanText, depth + 1);
    if (clean === undefined || name === "__proto__") return undefined;
    entries.push([cleanText(name), clean]);
  }
  return Object.fromEntries(entries);
}

/**
 * What a config says after a change. A change names only the fields it is about, so that two people can fill in different
 * ones at once. Null takes a field out, which is needed when another release does not know it any more.
 */
export const mergeConfig = (before: AssetConfig, change: AssetConfig): AssetConfig =>
  Object.fromEntries(
    Object.entries({ ...before, ...change }).filter(([, value]) => value !== null),
  );

/** All the words in a config, for the search. */
export function wordsOfConfig(value: Json): string[] {
  if (typeof value === "string")
    return /\s|[^\w-]/.test(value.trim()) || value.length < 25 ? [value] : [];
  if (value === null || typeof value !== "object") return [];
  return Object.values(value).flatMap((each: Json) => wordsOfConfig(each));
}

export type AssetData = EntityDataByType["asset"];
export const isAsset = (data: EntityData): data is AssetData => "templateRelease" in data;

/** What is not right yet, and at which field of the config. */
export interface AssetProblem {
  /** Empty if it is about none in particular. */
  path: (string | number)[];
  /** For agents. The app says it in its own words, by `code`. */
  message: string;
  code?: string;
  values?: Record<string, string | number>;
}

/** An asset, a proposal or an invoice the way people get it: its name as a file, and every page as WebP in Base64. */
export interface PdfPages {
  name: string;
  pages: string[];
  /** Left out if everything fits. */
  problems?: AssetProblem[];
}

type Both = { en: string; de: string };
/** What a release of a template says about itself. */
export interface TemplateManifest {
  name: Both;
  description: Both;
  records: AssetDataSubject[];
  needsRecord: boolean;
  /** The invoice or the proposal itself, and not something else about it. */
  prints?: "invoice" | "proposal";
  /** JSON schema of the config. Each field says what it is called and how it is filled in: see `fields.ts` in the kit. */
  schema: Record<string, unknown>;
  example: AssetConfig;
}
/** What a release of a design system says about itself. */
export interface DesignManifest {
  name: string;
  description: string;
  rules: string[];
  components: Record<string, string>;
}
export type AssetDataSubject = NonNullable<EntityDataByType["template"]["recordTypes"]>[number];

/** A template of the library that comes with unite. */
export interface LibraryEntry {
  /** Such as plain/invoice. */
  key: string;
  design: string;
  name: Both;
  description: Both;
  records: AssetDataSubject[];
  needsRecord: boolean;
  /** Set if it draws the invoice or the proposal itself. */
  prints?: TemplateManifest["prints"];
  /** The template made of it, if it is here already. */
  templateId?: string;
}
