import { z } from "zod";
import { type EntityType, entityTypes } from "./entities.js";

export const searchQuerySchema = z.object({
  text: z.string().trim().min(1).max(500),
  type: z.enum(entityTypes).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export interface SearchHit {
  id: string;
  type: EntityType;
  title: string;
  /** The passage that fits best. */
  snippet: string;
  /** What the hit belongs to, for comments, attached files and transcripts. */
  targetId: string | null;
  /** Where in a transcript it was said, in seconds, if that is known. */
  at?: number | null;
}

export interface SearchResult {
  /** Contain the words, or something spelled like them. Best first. */
  matches: SearchHit[];
}

export interface RelatedResult {
  /** False if the server runs without the language model. */
  available: boolean;
  /** About the same thing in other words. Best first, and always a guess. */
  related: SearchHit[];
}

const SNIPPET_LENGTH = 200;

/** The part of the text around the first word that was searched for. */
export function cutSnippet(text: string, words: string[]) {
  const flat = text.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  const places = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0);
  const start = Math.max(0, (places.length ? Math.min(...places) : 0) - SNIPPET_LENGTH / 4);
  const from = start === 0 ? 0 : flat.indexOf(" ", start) + 1;
  const part = flat.slice(from, from + SNIPPET_LENGTH);
  return `${from > 0 ? "… " : ""}${part}${from + SNIPPET_LENGTH < flat.length ? " …" : ""}`;
}
