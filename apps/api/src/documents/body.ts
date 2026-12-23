import {
  EMPTY_BODY,
  EMPTY_PARTS,
  fragmentNameOf,
  mentionConfig,
  readUtterance,
  type TextPartName,
  textParts,
  UTTERANCES,
} from "@unite/contracts";
import * as Y from "yjs";

export const fragmentOf = (doc: Y.Doc, part: TextPartName = "notes") =>
  doc.getXmlFragment(fragmentNameOf(part));

export function loadBody(updates: Iterable<Uint8Array>): Y.Doc {
  const doc = new Y.Doc();
  // The same for every type. What a type does not have simply stays empty.
  for (const start of [EMPTY_BODY, EMPTY_PARTS]) Y.applyUpdate(doc, Buffer.from(start, "base64"));
  for (const update of updates) Y.applyUpdate(doc, update);
  return doc;
}

/** One update with the same effect. Going through a document also drops deleted text for good. */
export function mergeUpdates(updates: Iterable<Uint8Array>): Buffer {
  return Buffer.from(Y.encodeStateAsUpdate(loadBody(updates)));
}

export function isValidUpdate(update: Uint8Array): boolean {
  try {
    Y.applyUpdate(new Y.Doc(), update);
    return true;
  } catch {
    return false;
  }
}

/** The Yjs clients whose writing an update contains, and how far each of them has got. */
export function clocksIn(update: Uint8Array): Map<number, number> {
  const clocks = new Map<number, number>();
  for (const struct of Y.decodeUpdate(update).structs) {
    // Marks a gap: text this update knows about but does not bring along.
    if (struct instanceof Y.Skip) continue;
    const { id, length } = struct;
    clocks.set(id.client, Math.max(clocks.get(id.client) ?? 0, id.clock + length));
  }
  return clocks;
}

/** Whether an update takes away anything that was written. */
export const removesText = (update: Uint8Array) => Y.decodeUpdate(update).ds.clients.size > 0;

/** Text by one Yjs client. */
export interface Run {
  text: string;
  client: number;
}

export interface BlockText {
  id: string;
  type: string;
  runs: Run[];
  /** Everything that makes up the block, for noticing changes the text does not show. */
  markup: string;
}

const CELLS = new Set(["tableCell", "tableHeader"]);

/**
 * All blocks from top to bottom, including nested ones, with the author of every piece of text. Of a
 * transcript, each utterance is a block.
 */
export function readBlocks(doc: Y.Doc): BlockText[] {
  const blocks: BlockText[] = [];
  const visit = (parent: Y.XmlFragment) => {
    for (const child of parent.toArray()) {
      if (!(child instanceof Y.XmlElement)) continue;
      if (child.nodeName !== "blockContainer") {
        visit(child);
        continue;
      }
      const parts = child.toArray().filter((part) => part instanceof Y.XmlElement);
      const content = parts.find((part) => part.nodeName !== "blockGroup");
      if (content) {
        blocks.push({
          id: String(child.getAttribute("id") ?? ""),
          type: content.nodeName,
          runs: readRuns(content),
          markup: content.toString(),
        });
      }
      for (const part of parts) if (part.nodeName === "blockGroup") visit(part);
    }
  };
  for (const part of textParts) visit(fragmentOf(doc, part));
  for (const entry of doc.getArray(UTTERANCES)) {
    const utterance = readUtterance(entry);
    if (!utterance) continue;
    const { id, speaker, text } = utterance;
    const client = (entry as Y.Map<unknown>)._item?.id.client ?? 0;
    const said = speaker ? `${speaker}: ${text}` : text;
    const markup = JSON.stringify(utterance);
    blocks.push({ id, type: "utterance", runs: [{ text: said, client }], markup });
  }
  return blocks;
}

/** Who and what is named in the texts, as "member/<id>" or "<type>/<id>". */
export function mentionsInDoc(doc: Y.Doc): Set<string> {
  const found = new Set<string>();
  const visit = (parent: Y.XmlFragment) => {
    for (const child of parent.toArray()) {
      if (!(child instanceof Y.XmlElement)) continue;
      if (child.nodeName !== mentionConfig.type) visit(child);
      else found.add(`${child.getAttribute("entity")}/${child.getAttribute("id")}`);
    }
  };
  for (const part of textParts) visit(fragmentOf(doc, part));
  return found;
}

export const plainText = (runs: { text: string }[]) => runs.map(({ text }) => text).join("");

function readRuns(node: Y.XmlElement): Run[] {
  const runs: Run[] = [];
  const add = (text: string, client: number) => {
    const last = runs.at(-1);
    if (last?.client === client) last.text += text;
    else runs.push({ text, client });
  };
  const visit = (element: Y.XmlElement) => {
    const client = element._item?.id.client ?? 0;
    if (element.nodeName === "hardBreak") add("\n", client);
    if (element.nodeName === mentionConfig.type) add(element.getAttribute("title") ?? "", client);
    if (CELLS.has(element.nodeName) && runs.length) add(" | ", client);
    for (const child of element.toArray()) {
      if (child instanceof Y.XmlElement) visit(child);
      else if (child instanceof Y.XmlText) {
        for (let item = child._start; item; item = item.right) {
          if (!item.deleted && item.content instanceof Y.ContentString) {
            add(item.content.str, item.id.client);
          }
        }
      }
    }
  };
  visit(node);
  // Pictures and files have no text of their own.
  if (!runs.length) {
    const label =
      node.getAttribute("caption") || node.getAttribute("name") || node.getAttribute("url");
    if (label) add(label, node._item?.id.client ?? 0);
  }
  return runs;
}
