import { BODY_FRAGMENT, type TypeWithBody } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { useEffect, useState } from "react";
import type { Doc, XmlFragment } from "yjs";
import { fileIdOf } from "@/lib/files";
import { recordsIn, urlsIn } from "@/lib/text-files";
import { useSync } from "./use-sync";

const NONE: ReadonlySet<string> = new Set();

/** The addresses of all files in a text, also while somebody is writing it. */
export const useUrlsIn = (doc: Doc | undefined) => useFound(doc, urlsIn);

/** The records that are mentioned in a text. */
export const useRecordsIn = (doc: Doc | undefined) => useFound(doc, recordsIn);

function useFound(
  doc: Doc | undefined,
  find: (fragment: XmlFragment) => string[],
): ReadonlySet<string> {
  const [found, setFound] = useState("");
  useEffect(() => {
    if (!doc) return;
    const read = () => setFound(find(doc.getXmlFragment(BODY_FRAGMENT)).join("\n"));
    read();
    doc.on("update", read);
    return () => doc.off("update", read);
  }, [doc, find]);
  return found ? new Set(found.split("\n")) : NONE;
}

/** Which files are shown in the text of a record. Without a type, there is no text. */
export function useTextFiles(type: TypeWithBody | undefined, id: string): ReadonlySet<string> {
  const client = useSync();
  const { resets } = client;
  const [doc, setDoc] = useState<Doc>();
  // Texts opened before a reset are out of date.
  useEffect(() => {
    if (!type) return;
    let opened: Body | undefined;
    let isActive = true;
    void client.openBody(type, id).then((body) => {
      if (!isActive) return body.close();
      opened = body;
      setDoc(body.doc);
    });
    return () => {
      isActive = false;
      setDoc(undefined);
      opened?.close();
    };
  }, [client, resets, type, id]);
  const urls = useUrlsIn(doc);
  return new Set([...urls].flatMap((url) => fileIdOf(url) ?? []));
}
