import type { LocalEntity } from "@unite/sync";
import { FileIcon, FileTextIcon, FilmIcon, ImageIcon, MusicIcon } from "lucide-react";
import { usePreview } from "@/lib/files";
import { cn } from "@/lib/utils";

function iconFor(mimeType: string) {
  if (mimeType.startsWith("image/")) return ImageIcon;
  if (mimeType.startsWith("video/")) return FilmIcon;
  if (mimeType.startsWith("audio/")) return MusicIcon;
  return /text|pdf|document|sheet|presentation|msword|excel/.test(mimeType)
    ? FileTextIcon
    : FileIcon;
}

export function Thumbnail({ file, className }: { file: LocalEntity<"file">; className?: string }) {
  const { url, onError } = usePreview(file);
  const Icon = iconFor(file.data.mimeType);
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground",
        className,
      )}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={onError}
          className={cn(
            "size-full object-cover",
            file.data.mimeType === "application/pdf" && "object-top-left",
          )}
        />
      ) : (
        <Icon aria-hidden="true" className="size-1/3 min-w-4 max-w-10" />
      )}
    </span>
  );
}
