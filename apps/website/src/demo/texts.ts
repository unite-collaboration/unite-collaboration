import {
  EMPTY_BODY,
  EMPTY_PARTS,
  fragmentNameOf,
  type TextPartName,
  UTTERANCES,
  type Utterance,
} from "@unite/contracts";
import * as Y from "yjs";

/** A few words, with what is bold in `**` and with records in between. */
export type Words = string | (string | Named)[];
export interface Named {
  entity: string;
  id: string;
  title: string;
}

export interface Line {
  is:
    | "paragraph"
    | "heading"
    | "bulletListItem"
    | "numberedListItem"
    | "checkListItem"
    | "quote"
    | "callout"
    | "divider";
  words?: Words;
  props?: Record<string, unknown>;
  inside?: Line[];
}

export const text = (words: Words): Line => ({ is: "paragraph", words });
export const heading = (words: Words, level = 2): Line => ({
  is: "heading",
  words,
  props: { level },
});
export const bullet = (words: Words, inside: Line[] = []): Line => ({
  is: "bulletListItem",
  words,
  inside,
});
export const step = (words: Words): Line => ({ is: "numberedListItem", words });
export const check = (words: Words, checked = false): Line => ({
  is: "checkListItem",
  words,
  props: { checked },
});
export const quote = (words: Words): Line => ({ is: "quote", words });
export const callout = (icon: string, color: string, words: Words): Line => ({
  is: "callout",
  words,
  props: { icon, color },
});

const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
function toBase64(bytes: Uint8Array) {
  let all = "";
  for (const byte of bytes) all += String.fromCharCode(byte);
  return btoa(all);
}

function contentOf(words: Words): (Y.XmlText | Y.XmlElement)[] {
  return (typeof words === "string" ? [words] : words).map((part) => {
    if (typeof part !== "string") {
      const mention = new Y.XmlElement("mention");
      for (const [name, value] of Object.entries(part)) mention.setAttribute(name, value);
      return mention;
    }
    const content = new Y.XmlText();
    let at = 0;
    for (const [index, piece] of part.split("**").entries()) {
      if (piece) content.insert(at, piece, index % 2 ? { bold: {} } : {});
      at += piece.length;
    }
    return content;
  });
}

let count = 0;
function blockOf({ is, words = "", props = {}, inside = [] }: Line): Y.XmlElement {
  const container = new Y.XmlElement("blockContainer");
  container.setAttribute("id", `demo-${count++}`);
  const block = new Y.XmlElement(is);
  // The editor keeps numbers and yes or no as they are, although Yjs says that all of them are words.
  for (const [name, value] of Object.entries(props)) block.setAttribute(name, value as string);
  if (is !== "divider") block.insert(0, contentOf(words));
  container.insert(0, [block]);
  if (inside.length) {
    const group = new Y.XmlElement("blockGroup");
    group.insert(0, inside.map(blockOf));
    container.insert(1, [group]);
  }
  return container;
}

/** What the server of unite would have for these texts: an update to an empty body, see `EMPTY_BODY`. */
export function writeTexts(texts: Partial<Record<TextPartName, Line[]>>): string {
  const doc = new Y.Doc();
  for (const start of [EMPTY_BODY, EMPTY_PARTS]) Y.applyUpdate(doc, fromBase64(start));
  const before = Y.encodeStateVector(doc);
  doc.transact(() => {
    for (const [part, lines] of Object.entries(texts)) {
      const root = doc.getXmlFragment(fragmentNameOf(part as TextPartName)).get(0) as Y.XmlElement;
      root.delete(0, root.length);
      root.insert(0, lines.map(blockOf));
    }
  });
  return toBase64(Y.encodeStateAsUpdate(doc, before));
}

/** What was said, in order. */
export function writeTranscript(lines: Omit<Utterance, "id">[]): string {
  const doc = new Y.Doc();
  const before = Y.encodeStateVector(doc);
  doc
    .getArray(UTTERANCES)
    .push(
      lines.map(
        (line, index) =>
          new Y.Map(Object.entries({ id: `said-${index}`, ...line }) as [string, unknown][]),
      ),
    );
  return toBase64(Y.encodeStateAsUpdate(doc, before));
}
