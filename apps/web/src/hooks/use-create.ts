import {
  type CreateData,
  EMPTY_BODY,
  EMPTY_PARTS,
  type EntityType,
  hasBody,
} from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { applyUpdate, Doc, encodeStateAsUpdate } from "yjs";
import { toast } from "@/components/ui/toast";
import { addFiles } from "@/lib/files";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { replaceUrls } from "@/lib/text-files";
import { useClient } from "./use-sync";

const EMPTY = [EMPTY_BODY, EMPTY_PARTS].map((start) =>
  Uint8Array.from(atob(start), (letter) => letter.charCodeAt(0)),
);

/** A text that belongs to nothing yet. */
function emptyText() {
  const doc = new Doc();
  for (const start of EMPTY) applyUpdate(doc, start);
  return doc;
}

/** A file that was chosen before there is a record. In the text, it goes by `url` until then. */
export interface DraftFile {
  file: File;
  url: string;
}

async function keepText(client: SyncClient, type: EntityType, id: string, draft: Doc) {
  if (!hasBody(type)) return;
  const body = await client.openBody(type, id);
  applyUpdate(body.doc, encodeStateAsUpdate(draft));
  await body.flush();
  body.close();
}

/**
 * Makes a record together with its text and its files. `draft` is the text until then, and `sourceId` what it
 * comes out of.
 */
export function useCreate(type: EntityType, sourceId?: string) {
  const client = useClient();
  const [draft] = useState(emptyText);
  const [isWritten, setIsWritten] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const mark = () => setIsWritten(true);
    draft.on("update", mark);
    return () => draft.off("update", mark);
  }, [draft]);

  return {
    draft,
    isBusy,
    /** Returns the id. With `tells`, a note leads to the new record. */
    create: async (data: Record<string, unknown>, files: DraftFile[], tells: boolean) => {
      setIsBusy(true);
      try {
        // Whoever leaves out a category means it: otherwise it would be that of what this comes from.
        const known = Object.entries(data).filter(
          ([name, value]) => name === "categoryId" || (value !== null && value !== ""),
        );
        const id = await client.create(type, Object.fromEntries(known) as CreateData<EntityType>);
        const added = new Map<string, string>();
        const problem = await addFiles(
          client,
          files.map(({ file }) => file),
          id,
          (file, fileId) => {
            const url = files.find((each) => each.file === file)?.url;
            if (url) added.set(url, fileId);
          },
        );
        if (added.size) replaceUrls(draft, added);
        if (isWritten) await keepText(client, type, id, draft);
        if (sourceId) {
          await client.create("reference", { fromId: id, toId: sourceId, kind: "source" });
        }
        if (problem) toast.add({ type: "error", title: problem });
        else if (tells) tell(type, id, String(data.title ?? data.name ?? data.statement ?? ""));
        return id;
      } finally {
        setIsBusy(false);
      }
    },
  };
}

/** Whoever makes something mostly goes on with what they were doing. */
function tell(type: EntityType, id: string, title: string) {
  const note = toast.add({
    type: "success",
    title: t("“{title}” was created", { title }),
    actionProps: {
      children: t("Show"),
      onClick: () => {
        navigate(hrefOf({ type, id }));
        toast.close(note);
      },
    },
  });
}
