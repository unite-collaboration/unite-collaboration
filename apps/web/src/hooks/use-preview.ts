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

function readLines(fragment: XmlFragment): PreviewLine[] {
  const lines: PreviewLine[] = [];
  const visit = (node: XmlFragment) => {
    for (const child of node.toArray()) {
      if (lines.length === MAX_LINES) return;
      if (child instanceof XmlText) {
        const parts = child.toDelta() as { insert: unknown }[];
        const text = parts.map(({ insert }) => (typeof insert === "string" ? insert : "")).join("");
        if (!text.trim()) continue;
        const name = node instanceof XmlElement ? node.nodeName : "";
        const kind = name === "heading" ? name : name.endsWith("ListItem") ? "item" : "text";
        lines.push({ id: lines.length, kind, text: text.slice(0, MAX_LENGTH) });
      } else if (child instanceof XmlFragment) visit(child);
    }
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
