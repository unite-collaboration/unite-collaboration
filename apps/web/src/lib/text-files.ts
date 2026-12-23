import { fileUrl } from "@unite/contracts";
import { XmlElement, type XmlFragment, XmlText } from "yjs";

/** Every address of a picture or a file in a text. */
export function urlsIn(fragment: XmlFragment): string[] {
  const urls: string[] = [];
  visit(fragment, (element) => {
    const url = element.getAttribute("url");
    if (url) urls.push(url);
  });
  return urls;
}

/** Once a file has got its place in the workspace, the text follows it there. */
export function replaceUrls(fragment: XmlFragment, ids: ReadonlyMap<string, string>) {
  visit(fragment, (element) => {
    const id = ids.get(element.getAttribute("url") ?? "");
    if (id) element.setAttribute("url", fileUrl(id));
  });
}

function visit(node: XmlFragment, see: (element: XmlElement) => void) {
  for (const child of node.toArray()) {
    if (child instanceof XmlText || !(child instanceof XmlElement)) continue;
    see(child);
    visit(child, see);
  }
}

/** The record a link leads to, if it is one in here. */
export const recordIdOf = (href: string) => /^\/?#\/[a-z-]+\/([0-9a-f-]{36})$/.exec(href)?.[1];

/** Every record that is mentioned in a text. */
export function recordsIn(fragment: XmlFragment): string[] {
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
  read(fragment);
  return [...ids];
}
