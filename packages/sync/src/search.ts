import {
  cutSnippet,
  describeData,
  EMPTY_BODY,
  EMPTY_PARTS,
  type Entity,
  type EntityType,
  fragmentNameOf,
  inWords,
  isSearchable,
  mentionConfig,
  placeOfWords,
  readUtterance,
  type SearchHit,
  textParts,
  UTTERANCES,
} from "@unite/contracts";
import * as Y from "yjs";
import { fromBase64 } from "./base64.js";

const LIMIT = 20;

/** Every word has to appear somewhere in an entity. Titles count more than the rest. */
export function searchLocally(
  entities: Entity[],
  bodies: ReadonlyMap<string, string>,
  query: string,
  only?: EntityType,
): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const titles = new Map(entities.map((entity) => [entity.id, describeData(entity.data).title]));
  return entities
    .filter(({ type }) => (only ? type === only : isSearchable(type)))
    .flatMap((entity) => {
      const { title, text: ownText } = describeData(entity.data);
      const text = [ownText && inWords(ownText), entity.content?.text, bodies.get(entity.id)]
        .filter(Boolean)
        .join("\n");
      const [inTitle, inText] = [title.toLowerCase(), text.toLowerCase()];
      if (!words.every((word) => inTitle.includes(word) || inText.includes(word))) return [];
      const score = words.filter((word) => inTitle.includes(word)).length;
      const targetId =
        "targetId" in entity.data
          ? entity.data.targetId
          : entity.type === "transcript" && "meetingId" in entity.data
            ? entity.data.meetingId
            : null;
      const hit: SearchHit = {
        id: entity.id,
        type: entity.type,
        title: title || (targetId && titles.get(targetId)) || "",
        snippet: cutSnippet(text, words),
        targetId,
      };
      return [{ hit, score, updatedAt: entity.updatedAt }];
    })
    .sort((a, b) => b.score - a.score || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, LIMIT)
    .map(({ hit }) => hit);
}

/** Where in a transcript these words are, in seconds. */
export function placeOf(updates: string[], words: string[]) {
  const doc = new Y.Doc();
  for (const update of updates) Y.applyUpdate(doc, fromBase64(update));
  const all = doc.getArray(UTTERANCES).toArray();
  return placeOfWords(
    all.flatMap((entry) => readUtterance(entry) ?? []),
    words,
  );
}

/** All texts of a record, one line per block. Of a transcript, one line per utterance. */
export function toPlainText(updates: string[]): string {
  const doc = new Y.Doc();
  for (const update of [EMPTY_BODY, EMPTY_PARTS, ...updates]) {
    Y.applyUpdate(doc, fromBase64(update));
  }
  const lines: string[] = [];
  /** Names stand between pieces of text, so the pieces go together on one line. */
  const visit = (node: Y.XmlFragment) => {
    let line = "";
    for (const child of node.toArray()) {
      if (child instanceof Y.XmlText) {
        const parts = child.toDelta() as { insert: unknown }[];
        line += parts.map(({ insert }) => (typeof insert === "string" ? insert : "")).join("");
      } else if (child instanceof Y.XmlElement && child.nodeName === mentionConfig.type) {
        line += child.getAttribute("title") ?? "";
      } else if (child instanceof Y.XmlFragment) visit(child);
    }
    if (line) lines.push(line);
  };
  for (const part of textParts) visit(doc.getXmlFragment(fragmentNameOf(part)));
  for (const entry of doc.getArray(UTTERANCES)) lines.push(readUtterance(entry)?.text ?? "");
  return lines.join("\n");
}
