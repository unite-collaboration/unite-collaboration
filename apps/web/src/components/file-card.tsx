import type { LocalEntity } from "@unite/sync";
import { Badge } from "@/components/ui/badge";
import { useEntity } from "@/hooks/use-sync";
import { describeSize, describeState } from "@/lib/files";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { Ago } from "./ago";
import { Visitors } from "./presence";
import { RecordIcon } from "./record-badge";
import { Thumbnail } from "./thumbnail";

interface FileCardProps {
  file: LocalEntity<"file">;
  isInText?: boolean;
  /** Says what it belongs to, where files of everything are next to each other. */
  hasTarget?: boolean;
}

/** A file, recognized by its picture. */
export function FileCard({ file, isInText, hasTarget }: FileCardProps) {
  const target = useEntity(hasTarget ? (file.data.targetId ?? "") : "");
  return (
    <a
      href={hrefOf(file)}
      className="group flex flex-col gap-2 rounded-2xl text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="relative">
        <Thumbnail
          file={file}
          className="lifts aspect-4/3 w-full rounded-2xl ring-1 ring-foreground/10 ring-inset"
        />
        {isInText && (
          <Badge variant="secondary" className="absolute top-2 left-2">
            {t("In the text")}
          </Badge>
        )}
      </span>
      <span className="flex min-w-0 items-start gap-2 px-1">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium group-hover:underline">{file.data.name}</span>
          <span className="text-muted-foreground text-xs">
            {describeState(file) ?? describeSize(file.data.size)}, <Ago at={file.createdAt} />
          </span>
          {target && titleOf(target) && (
            <span className="flex min-w-0 items-center gap-1 pt-0.5 text-muted-foreground text-xs">
              <RecordIcon entity={target} className="size-3.5" />
              <span className="truncate">{titleOf(target)}</span>
            </span>
          )}
        </span>
        <Visitors id={file.id} />
      </span>
    </a>
  );
}
