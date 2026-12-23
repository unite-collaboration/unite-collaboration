import type { LocalEntity } from "@unite/sync";
import { PaperclipIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { Ago } from "@/components/ago";
import { AddFilesButton, FileDrop, useAddFiles } from "@/components/file-drop";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { Thumbnail } from "@/components/thumbnail";
import { Toolbar } from "@/components/toolbar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useList } from "@/hooks/use-sync";
import { describeSize, describeState } from "@/lib/files";
import { hrefOf } from "@/lib/links";
import { setQuery, useAddress } from "@/lib/route";

/** All files, newest first, recognised by what they look like. */
export function FilesPage() {
  const adding = useAddFiles();
  const { query } = useAddress();
  const find = new URLSearchParams(query).get("find") ?? "";
  const all = useList("file");
  const files = all
    .filter(({ data }) => data.name.toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Page title="Files" actions={<AddFilesButton add={adding.add} />}>
      <FileDrop label="All files" className="flex-1" {...adding}>
        {all.length === 0 ? (
          <Nothing
            icon={PaperclipIcon}
            title="No files yet"
            action={<AddFilesButton add={adding.add} />}
          >
            Drop pictures and documents here. Their text can be searched, too.
          </Nothing>
        ) : (
          <Toolbar>
            <InputGroup className="ml-auto h-8 w-full sm:w-56">
              <InputGroupInput
                type="search"
                aria-label="Filter by name"
                placeholder="Filter by name"
                value={find}
                onChange={(event) => setQuery({ find: event.target.value })}
              />
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
            </InputGroup>
          </Toolbar>
        )}
        {all.length > 0 && files.length === 0 && (
          <Nothing icon={SearchXIcon} title="No file is called that" />
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 empty:hidden">
          {files.map((file) => (
            <li key={file.id}>
              <FileCard file={file} />
            </li>
          ))}
        </ul>
      </FileDrop>
    </Page>
  );
}

function FileCard({ file }: { file: LocalEntity<"file"> }) {
  return (
    <a
      href={hrefOf(file)}
      className="group flex flex-col gap-2 rounded-2xl text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Thumbnail
        file={file}
        className="aspect-4/3 w-full rounded-2xl ring-1 ring-foreground/10 ring-inset"
      />
      <span className="flex min-w-0 items-start gap-2 px-1">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium group-hover:underline">{file.data.name}</span>
          <span className="text-muted-foreground text-xs">
            {describeState(file) ?? describeSize(file.data.size)}, <Ago at={file.createdAt} />
          </span>
        </span>
        <Visitors id={file.id} />
      </span>
    </a>
  );
}
