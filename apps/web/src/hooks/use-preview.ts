import { BODY_FRAGMENT, type TypeWithBody } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { useEffect, useState } from "react";
import { XmlElement, XmlFragment, XmlText } from "yjs";
import { useClient } from "./use-sync";

/** More does not fit on a card. */
const MAX_LINES = 9;
const MAX_LENGTH = 160;

export interface PreviewLine {
  id: number;
  kind: "heading" | "item" | "text";
  text: string;
}

/** What is written, and the names of what is mentioned in between. */
function textIn(node: unknown): string {
  if (node instanceof XmlText) {
    const parts = node.toDelta() as { insert: unknown }[];
    return parts.map(({ insert }) => (typeof insert === "string" ? insert : "")).join("");
  }
  return node instanceof XmlElement ? (node.getAttribute("title") ?? "") : "";
}

function readLines(fragment: XmlFragment): PreviewLine[] {
  const lines: PreviewLine[] = [];
  const visit = (node: XmlFragment) => {
    const children = node.toArray();
    if (children.some((child) => child instanceof XmlText)) {
      const text = children.map(textIn).join("");
      if (!text.trim() || lines.length === MAX_LINES) return;
      const name = node instanceof XmlElement ? node.nodeName : "";
      const kind = name === "heading" ? name : name.endsWith("ListItem") ? "item" : "text";
      lines.push({ id: lines.length, kind, text: text.slice(0, MAX_LENGTH) });
      return;
    }
    for (const child of children) if (child instanceof XmlFragment) visit(child);
  };
  visit(fragment);
  return lines;
}

/** How a text begins, also while others are writing it. Undefined until it has been read. */
export function usePreview(type: TypeWithBody, id: string): PreviewLine[] | undefined {
  const client = useClient();
  const [lines, setLines] = useState<PreviewLine[]>();

  useEffect(() => {
    let opened: Body | undefined;
    let isActive = true;
    void client.openBody(type, id).then((body) => {
      if (!isActive) return body.close();
      opened = body;
      const read = () => setLines(readLines(body.doc.getXmlFragment(BODY_FRAGMENT)));
      read();
      body.doc.on("update", read);
    });
    return () => {
      isActive = false;
      opened?.close();
    };
  }, [client, type, id]);

  return lines;
}
