import { fileUrl, fragmentNameOf, textParts } from "@unite/contracts";
import { type Doc, XmlElement, type XmlFragment, XmlText } from "yjs";

/** All texts of a record. What a type does not have is empty. */
const textsIn = (doc: Doc) => textParts.map((part) => doc.getXmlFragment(fragmentNameOf(part)));

/** Every address of a picture or a file in a text. */
export function urlsIn(doc: Doc): string[] {
  const urls: string[] = [];
  for (const text of textsIn(doc)) {
    visit(text, (element) => {
      const url = element.getAttribute("url");
      if (url) urls.push(url);
    });
  }
  return urls;
}

/** Once a file has got its place in the workspace, the text follows it there. */
export function replaceUrls(doc: Doc, ids: ReadonlyMap<string, string>) {
  for (const text of textsIn(doc)) {
    visit(text, (element) => {
      const id = ids.get(element.getAttribute("url") ?? "");
      if (id) element.setAttribute("url", fileUrl(id));
    });
  }
}

/** Which text a block is in. */
export const partOfBlock = (doc: Doc, blockId: string) =>
  textParts.find((part) => {
    let isThere = false;
    visit(doc.getXmlFragment(fragmentNameOf(part)), (element) => {
      isThere ||= element.getAttribute("id") === blockId;
    });
    return isThere;
  });

function visit(node: XmlFragment, see: (element: XmlElement) => void) {
  for (const child of node.toArray()) {
    if (child instanceof XmlText || !(child instanceof XmlElement)) continue;
    see(child);
    visit(child, see);
  }
}

/** The record a link leads to, if it is one in here. */
export const recordIdOf = (href: string) => /^(?:\/?#)?\/[a-z-]+\/([0-9a-f-]{36})$/.exec(href)?.[1];

/**
 * The record an address leads to that somebody has copied, from the browser or from the app. Not if it says more than the
 * record, such as a place in a transcript: that would get lost.
 */
export function recordIdOfAddress(text: string): string | undefined {
  const address = text.trim().replace(/^unite:/i, location.protocol);
  if (/\s/.test(address) || !URL.canParse(address)) return undefined;
  const { host, pathname, search, hash } = new URL(address);
  if (host !== location.host || search) return undefined;
  return recordIdOf(pathname === "/" ? hash : pathname + hash);
}

/** Every record that a link in a text leads to. */
export function recordsIn(doc: Doc): string[] {
  const ids = new Set<string>();
  const read = (node: XmlFragment) => {
    for (const child of node.toArray()) {
      if (child instanceof XmlElement) read(child);
      else if (child instanceof XmlText) {
        for (const { attributes } of child.toDelta() as {
          attributes?: Record<string, unknown>;
        }[]) {
          const id = recordIdOf(String((attributes?.link as { href?: string })?.href ?? ""));
          if (id) ids.add(id);
        }
      }
    }
  };
  for (const text of textsIn(doc)) read(text);
  return [...ids];
}
