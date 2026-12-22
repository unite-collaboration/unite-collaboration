import { BODY_FRAGMENT, cutSnippet, type Entity, type SearchHit } from "@unite/contracts";
import * as Y from "yjs";
import { fromBase64 } from "./base64.js";

const LIMIT = 20;

/** Every word has to appear somewhere in an entity. Titles count more than the rest. */
export function searchLocally(
  entities: Entity[],
  bodies: ReadonlyMap<string, string>,
  query: string,
): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const titles = new Map(entities.map((entity) => [entity.id, readText(entity).title]));
  return entities
    .flatMap((entity) => {
      const { title, text: ownText } = readText(entity);
      const text = [ownText, bodies.get(entity.id)].filter(Boolean).join("\n");
      const [inTitle, inText] = [title.toLowerCase(), text.toLowerCase()];
      if (!words.every((word) => inTitle.includes(word) || inText.includes(word))) return [];
      const score = words.filter((word) => inTitle.includes(word)).length;
      const targetId = "targetId" in entity.data ? entity.data.targetId : null;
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

/** The text of a document, one line per block. */
export function toPlainText(updates: string[]): string {
  const doc = new Y.Doc();
  for (const update of updates) Y.applyUpdate(doc, fromBase64(update));
  const lines: string[] = [];
  const visit = (node: Y.XmlFragment) => {
    for (const child of node.toArray()) {
      if (child instanceof Y.XmlText) {
        const parts = child.toDelta() as { insert: unknown }[];
        lines.push(parts.map(({ insert }) => (typeof insert === "string" ? insert : "")).join(""));
      } else if (child instanceof Y.XmlFragment) visit(child);
    }
  };
  visit(doc.getXmlFragment(BODY_FRAGMENT));
  return lines.join("\n");
}

function readText({ data, content }: Entity): { title: string; text: string } {
  if ("body" in data) return { title: "", text: data.body };
  if ("hash" in data) {
    return { title: data.name, text: [data.description, content?.text].filter(Boolean).join("\n") };
  }
  if ("name" in data) return { title: data.name, text: data.notes };
  return { title: data.title, text: "notes" in data ? data.notes : "" };
}
