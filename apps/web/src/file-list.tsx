import type { LocalEntity } from "@unite/sync";
import { Visitors } from "./document-list";
import { FileDrop } from "./file-drop";
import { describeSize, describeState } from "./files";
import { hrefOf } from "./links";
import { Thumbnail } from "./thumbnail";
import { useSync } from "./use-sync";

export function FileList() {
  const files = useSync()
    .list("file")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-4">
      <FileDrop label="All files" className="min-h-80">
        {files.length === 0 && (
          <p className="mt-16 text-center text-muted-foreground text-sm">
            Drop pictures and documents here. Their text can be searched, too.
          </p>
        )}
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {files.map((file) => (
            <FileCard key={file.id} file={file} />
          ))}
        </ul>
      </FileDrop>
    </main>
  );
}

function FileCard({ file }: { file: LocalEntity<"file"> }) {
  return (
    <li>
      <a
        href={hrefOf(file)}
        className="grid gap-2 overflow-hidden rounded-2xl bg-card pb-3 text-sm ring-1 ring-foreground/10 hover:bg-muted/50"
      >
        <Thumbnail file={file} className="aspect-4/3 w-full" />
        <span className="grid gap-1 px-3">
          <span className="truncate font-medium">{file.data.name}</span>
          <span className="text-muted-foreground text-xs">
            {describeState(file) ?? describeSize(file.data.size)}
          </span>
          <span className="flex flex-wrap gap-1 empty:hidden">
            <Visitors id={file.id} />
          </span>
        </span>
      </a>
    </li>
  );
}
