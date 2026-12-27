import type { LocalEntity } from "@unite/sync";
import { PaperclipIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { FileCard } from "@/components/file-card";
import { AddFilesButton, FileDrop, useAddFiles } from "@/components/file-drop";
import { FilesTarget } from "@/components/files-target";
import { FilterField, FilterMenu } from "@/components/filter-menu";
import { FilterSelect } from "@/components/filter-select";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Toolbar } from "@/components/toolbar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useClient, useList } from "@/hooks/use-sync";
import { fileKinds, kindOfFile } from "@/lib/files";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { setQuery, useAddress } from "@/lib/route";
import { cn } from "@/lib/utils";

/** All files, newest first, recognised by what they look like. */
export function FilesPage() {
  const { add, problem } = useAddFiles();
  const client = useClient();
  /** Chosen, and not added yet. */
  const [chosen, setChosen] = useState<File[]>([]);
  const adding = { problem, add: async (files: Iterable<File>) => setChosen([...files]) };
  const { query } = useAddress();
  const asked = new URLSearchParams(query);
  const find = asked.get("find") ?? "";
  const only = asked.get("only") ?? "";
  const all = useList("file");
  const present = new Set(all.map(({ data }) => kindOfFile(data)));
  /** Whoever looks for a contract often only knows whose it is. */
  const nameOf = ({ data }: LocalEntity<"file">) =>
    `${data.name} ${titleOf(client.get(data.targetId ?? ""))}`.toLowerCase();
  const files = all
    .filter((file) => !only || kindOfFile(file.data) === only)
    .filter((file) => nameOf(file).includes(find.trim().toLowerCase()))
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
            <FilterMenu
              count={[only, find].filter(Boolean).length}
              onClear={() => setQuery({ only: "", find: "" })}
            >
              <FilterSelect
                label={t("Kind")}
                all={t("All kinds")}
                value={only}
                options={fileKinds
                  .filter((kind) => present.has(kind) || kind === only)
                  .map((kind) => ({ value: kind, label: t(kind) }))}
                onChange={(kind) => setQuery({ only: kind })}
              />
              <FilterField label={t("Name")}>
                {(id) => (
                  <InputGroup className="h-8 w-56">
                    <InputGroupInput
                      id={id}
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
                )}
              </FilterField>
            </FilterMenu>
          </Toolbar>
        )}
        {all.length > 0 && files.length === 0 && (
          <Nothing icon={SearchXIcon} title={t("No file fits these filters")} />
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-4 empty:hidden">
          {files.map((file) => (
            <li key={file.id} data-record={file.id}>
              <FileCard file={file} hasTarget />
            </li>
          ))}
        </ul>
      </FileDrop>
      {chosen.length > 0 && (
        <FilesTarget files={chosen} onAdd={add} onClose={() => setChosen([])} />
      )}
    </Page>
  );
}
