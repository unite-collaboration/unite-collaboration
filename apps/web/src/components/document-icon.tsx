import type { LocalEntity } from "@unite/sync";
import { FileTextIcon, NotebookTextIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { emojiOf } from "./record-badge";

interface DocumentIconProps {
  document: LocalEntity;
  hasInside?: boolean;
  className?: string;
}

/** The emoji somebody chose for a document, or an icon in its place, equally wide. */
export function DocumentIcon({ document, hasInside = false, className }: DocumentIconProps) {
  const emoji = emojiOf(document);
  const Icon = hasInside ? NotebookTextIcon : FileTextIcon;
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-5 shrink-0 items-center justify-center leading-none", className)}
    >
      {emoji || <Icon className="size-5 text-muted-foreground" strokeWidth={1.75} />}
    </span>
  );
}
