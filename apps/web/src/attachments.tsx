import type { LocalEntity } from "@unite/sync";
import { FileDrop } from "./file-drop";
import { describeSize, describeState } from "./files";
import { hrefOf } from "./links";
import { Thumbnail } from "./thumbnail";
import { useSync } from "./use-sync";

/** The files of a task, project or document. */
export function Attachments({ targetId }: { targetId: string }) {
  const files = useSync()
    .list("file")
    .filter(({ data }) => data.targetId === targetId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <FileDrop targetId={targetId} label="Files">
      <ul className="mt-2 grid gap-1 empty:hidden">
        {files.map((file) => (
          <Attachment key={file.id} file={file} />
        ))}
      </ul>
    </FileDrop>
  );
}

function Attachment({ file }: { file: LocalEntity<"file"> }) {
  return (
    <li>
      <a href={hrefOf(file)} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-muted">
        <Thumbnail file={file} className="size-10 rounded-lg" />
        <span className="min-w-0 text-sm">
          <span className="block truncate">{file.data.name}</span>
          <span className="text-muted-foreground text-xs">
            {describeState(file) ?? describeSize(file.data.size)}
          </span>
        </span>
      </a>
    </li>
  );
}
