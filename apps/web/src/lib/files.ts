import { fileUrl, previewUrl } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { useSync } from "@/hooks/use-sync";

/** Addresses of files on this device, for as long as the page is open. */
const urls = new Map<string, Promise<string | undefined>>();

function localUrl(client: SyncClient, id: string, kind: "content" | "preview") {
  const key = `${kind}:${id}`;
  const known = urls.get(key);
  if (known) return known;
  const url = client.readFile(id, kind).then((blob) => {
    if (blob) return URL.createObjectURL(blob);
    // It may be there next time.
    urls.delete(key);
    return undefined;
  });
  urls.set(key, url);
  return url;
}

/** Stands in a document where a file was that has been deleted. */
const DELETED_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="90"><rect width="600" height="90" rx="16" fill="#71717a" fill-opacity=".15"/><text x="300" y="51" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#85858f">This file was deleted</text></svg>',
)}`;

/**
 * What the editor shows for an address in a document. Files come from this device, so that they are
 * there offline and while they are still being uploaded.
 */
export async function showableUrl(client: SyncClient, url: string): Promise<string> {
  const id = /\/api\/files\/([\da-f-]{36})\/content$/.exec(url)?.[1];
  if (id && client.isDeleted(id)) return DELETED_PICTURE;
  const file = id ? (client.get(id) as LocalEntity<"file"> | undefined) : undefined;
  if (!file) return url;
  // A drawing can contain scripts. Its picture cannot.
  const kind = file.data.mimeType === "image/svg+xml" ? "preview" : "content";
  return (
    (await localUrl(client, file.id, kind)) ?? (kind === "content" ? url : previewUrl(file.id))
  );
}

/** A small picture of a file, once there is one. */
export function usePreview({ id, data, content }: LocalEntity<"file">): string | undefined {
  const client = useSync();
  const [url, setUrl] = useState<string>();
  const ready = content?.preview ?? false;
  // Until the server has made a preview, the picture itself has to do.
  const shown = ready || /^image\/(png|jpeg|gif|webp|avif)$/.test(data.mimeType);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const found =
        (ready ? await localUrl(client, id, "preview") : undefined) ??
        (/^image\/(?!svg)/.test(data.mimeType) ? await localUrl(client, id, "content") : undefined);
      if (active) setUrl(found);
    };
    if (shown) void load();
    return () => {
      active = false;
    };
  }, [client, id, ready, shown, data.mimeType]);
  return url;
}

/** Shows the file in a new tab, or saves it if there is no connection. */
export async function openFile(client: SyncClient, { id, data, content }: LocalEntity<"file">) {
  if (client.status === "online" && content?.state !== "missing") {
    window.open(fileUrl(id), "_blank", "noopener");
    return;
  }
  const blob = await client.readFile(id);
  if (!blob) throw new Error("This file is not on this device yet. Open it once while online.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = data.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Adds files one after the other. Returns what went wrong. */
export async function addFiles(client: SyncClient, files: Iterable<File>, targetId?: string) {
  const problems: string[] = [];
  for (const file of files) {
    await client.addFile(file, targetId).catch((error: Error) => {
      problems.push(
        error.name === "FileTooLargeError"
          ? `${file.name} is larger than 200 MB.`
          : `${file.name} could not be added. Is there enough space on this device?`,
      );
    });
  }
  return problems.join(" ");
}

export function describeSize(bytes: number) {
  const units = ["byte", "kilobyte", "megabyte"] as const;
  const step = Math.min(2, Math.max(0, Math.floor(Math.log10(Math.max(1, bytes)) / 3)));
  return new Intl.NumberFormat(undefined, {
    style: "unit",
    unit: units[step],
    maximumFractionDigits: step === 2 ? 1 : 0,
  }).format(bytes / 1000 ** step);
}

export function describeState({ content, pending }: LocalEntity<"file">) {
  if (content?.state === "missing") return pending ? "Waiting for upload" : "Being uploaded";
  if (content?.state === "waiting") return "Being read";
  if (content?.state === "failed") return "Text could not be read";
  return undefined;
}
