import { fileUrl, previewUrl } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { useSync } from "@/hooks/use-sync";
import { locale, t } from "./i18n";

/** Addresses of files that are still on their way to the server, for as long as the page is open. */
const urls = new Map<string, Promise<string | undefined>>();

function localUrl(client: SyncClient, id: string) {
  const known = urls.get(id);
  if (known) return known;
  const url = client.localFile(id).then((blob) => {
    if (blob) return URL.createObjectURL(blob);
    urls.delete(id);
    return undefined;
  });
  urls.set(id, url);
  return url;
}

/** Stands in a document where a file was that has been deleted. */
const DELETED_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="90"><rect width="600" height="90" rx="16" fill="#71717a" fill-opacity=".15"/><text x="300" y="51" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#85858f">${t("This file was deleted")}</text></svg>`,
)}`;

/** Which file of the workspace an address in a text leads to. */
export const fileIdOf = (url: string) => /\/api\/files\/([\da-f-]{36})\/content$/.exec(url)?.[1];

/** Which other server an address in a text leads to. Undefined for what is here, on the device or in the text itself. */
export function outsideHostOf(url: string, page = location.href): string | undefined {
  if (!URL.canParse(url, page)) return undefined;
  const { protocol, origin, host } = new URL(url, page);
  if (protocol === "blob:" || protocol === "data:" || origin === new URL(page).origin) return;
  return host || protocol;
}

/** What the editor shows for an address in a document: the server has every file, except for those still being uploaded. */
export async function showableUrl(client: SyncClient, url: string): Promise<string> {
  const id = fileIdOf(url);
  if (id && client.isDeleted(id)) return DELETED_PICTURE;
  const file = id ? (client.get(id) as LocalEntity<"file"> | undefined) : undefined;
  if (!file) return url;
  // A drawing can contain scripts. Its picture cannot.
  if (file.data.mimeType === "image/svg+xml") return previewUrl(file.id);
  return (await localUrl(client, file.id)) ?? url;
}

/** What people look for among files. */
export const fileKinds = [
  "Pictures",
  "PDFs",
  "Documents",
  "Tables",
  "Slides",
  "Films",
  "Sounds",
  "Other",
] as const;

export function kindOfFile({
  name,
  mimeType,
}: {
  name: string;
  mimeType: string;
}): (typeof fileKinds)[number] {
  if (mimeType.startsWith("image/")) return "Pictures";
  if (mimeType.startsWith("video/")) return "Films";
  if (mimeType.startsWith("audio/")) return "Sounds";
  // Not every device knows the type of every file, but nearly every name ends with it.
  const ending = /\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
  if (mimeType === "application/pdf" || ending === "pdf") return "PDFs";
  if (/sheet|excel|csv/.test(mimeType) || /^(xlsx?|ods|csv|numbers)$/.test(ending)) return "Tables";
  if (/presentation|powerpoint/.test(mimeType) || /^(pptx?|odp|key)$/.test(ending)) return "Slides";
  if (
    /^text\/|word|opendocument\.text|rtf/.test(mimeType) ||
    /^(docx?|odt|rtf|md|txt|pages)$/.test(ending)
  ) {
    return "Documents";
  }
  return "Other";
}

interface Preview {
  url: string | undefined;
  /** For the picture that shows it: without a connection, there is only an icon. */
  onError: () => void;
}

/** A small picture of a file, once there is one. */
export function usePreview({ id, data, content }: LocalEntity<"file">): Preview {
  const client = useSync();
  const [url, setUrl] = useState<string>();
  const isOnline = client.status === "online";
  const ready = content?.preview ?? false;
  const arrived = content !== undefined && content.state !== "missing";
  // Until the server has made a preview, the picture itself has to do.
  const isPicture = /^image\/(png|jpeg|gif|webp|avif)$/.test(data.mimeType);
  // Back online, what failed is tried again.
  useEffect(() => {
    let active = true;
    if (ready) setUrl(previewUrl(id));
    else if (isPicture) {
      void localUrl(client, id).then((local) => {
        if (active) setUrl(local ?? (arrived ? fileUrl(id) : undefined));
      });
    } else setUrl(undefined);
    return () => {
      active = false;
    };
  }, [client, id, ready, arrived, isPicture, isOnline]);
  return { url, onError: () => setUrl(undefined) };
}

/** Shows the file in a new tab. What the server does not have yet is saved from here. */
export async function openFile(client: SyncClient, { id, data, content }: LocalEntity<"file">) {
  const isThere = content !== undefined && content.state !== "missing";
  if (client.status === "online" && isThere) {
    window.open(fileUrl(id), "_blank", "noopener");
    return;
  }
  const blob = await client.localFile(id);
  if (!blob) {
    throw new Error(
      isThere
        ? t("Files can only be opened with a connection.")
        : t("This file is still being uploaded."),
    );
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = data.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Adds files one after the other. Returns what went wrong. */
export async function addFiles(
  client: SyncClient,
  files: Iterable<File>,
  targetId?: string,
  onAdded?: (file: File, id: string) => void,
) {
  const problems: string[] = [];
  for (const file of files) {
    try {
      const id = await client.addFile(file, targetId);
      onAdded?.(file, id);
    } catch (error) {
      problems.push(problemOf(file, error as Error));
    }
  }
  return problems.join(" ");
}

/** Why a file could not be added. */
export const problemOf = ({ name }: File, error: Error) =>
  error.name === "FileTooLargeError"
    ? t("{name} is larger than 200 MB.", { name })
    : t("{name} could not be added. Is there enough space on this device?", { name });

export function describeSize(bytes: number) {
  const units = ["byte", "kilobyte", "megabyte"] as const;
  const step = Math.min(2, Math.max(0, Math.floor(Math.log10(Math.max(1, bytes)) / 3)));
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[step],
    maximumFractionDigits: step === 2 ? 1 : 0,
  }).format(bytes / 1000 ** step);
}

export function describeState({ content, pending }: LocalEntity<"file">) {
  if (content?.state === "missing") return pending ? t("Waiting for upload") : t("Being uploaded");
  if (content?.state === "waiting") return t("Being read");
  if (content?.state === "failed") return t("Text could not be read");
  return undefined;
}
