import { EMPTY_BODY, EMPTY_PARTS, fragmentNameOf } from "@unite/contracts";
import { applyUpdate, Doc, XmlElement, XmlText } from "yjs";

const EMPTY = [EMPTY_BODY, EMPTY_PARTS].map((start) =>
  Uint8Array.from(atob(start), (letter) => letter.charCodeAt(0)),
);

function bulletOf(line: string) {
  const block = new XmlElement("bulletListItem");
  block.insert(0, [new XmlText(line)]);
  const container = new XmlElement("blockContainer");
  container.setAttribute("id", crypto.randomUUID());
  container.insert(0, [block]);
  return container;
}

/** A text that belongs to nothing yet. With `lines`, it begins with a list of them. */
export function draftText(lines: readonly string[] = []) {
  const doc = new Doc();
  for (const start of EMPTY) applyUpdate(doc, start);
  if (!lines.length) return doc;
  const root = doc.getXmlFragment(fragmentNameOf("notes")).get(0) as XmlElement;
  doc.transact(() => {
    root.delete(0, root.length);
    root.insert(0, lines.map(bulletOf));
  });
  return doc;
}
