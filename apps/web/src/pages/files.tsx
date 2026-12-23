import { PaperclipIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { FileCard } from "@/components/file-card";
import { AddFilesButton, FileDrop, useAddFiles } from "@/components/file-drop";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Toolbar } from "@/components/toolbar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { setQuery, useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";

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
    <Page title={t("Files")} actions={<AddFilesButton add={adding.add} />}>
      <FileDrop
        label={t("All files")}
        className={cn("flex-1", all.length === 0 && "rounded-2xl border border-dashed")}
        {...adding}
      >
        {all.length === 0 ? (
          <Nothing
            icon={PaperclipIcon}
            title={t("No files yet")}
            action={<AddFilesButton add={adding.add} />}
          >
            {t("Drop pictures and documents here. Their text can be searched, too.")}
          </Nothing>
        ) : (
          <Toolbar>
            <InputGroup className="ml-auto h-8 w-full sm:w-56">
              <InputGroupInput
                type="search"
                aria-label={t("Filter by name")}
                placeholder={t("Filter by name")}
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
          <Nothing icon={SearchXIcon} title={t("No file is called that")} />
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 empty:hidden">
          {files.map((file) => (
            <li key={file.id} data-record={file.id}>
              <FileCard file={file} />
            </li>
          ))}
        </ul>
      </FileDrop>
    </Page>
  );
}
