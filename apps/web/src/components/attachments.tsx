import { hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { useTextFiles } from "@/hooks/use-text-files";
import { t } from "@/lib/i18n";
import { FileCard } from "./file-card";
import { DropZone, FileDrop, useAddFiles } from "./file-drop";

/** All files of a record, whether its text shows them or not. They can be dropped anywhere on this part. */
export function Attachments({ target: { id, type } }: { target: LocalEntity }) {
  const adding = useAddFiles(id);
  const inText = useTextFiles(hasBody(type) ? type : undefined, id);
  const files = useList("file")
    .filter(({ data }) => data.targetId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <FileDrop {...adding} label={t("Files")}>
      <DropZone onFiles={(added) => void adding.add(added)} className="py-4" />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4 empty:hidden">
        {files.map((file) => (
          <li key={file.id} data-record={file.id} className="min-w-0">
            <FileCard file={file} isInText={inText.has(file.id)} />
          </li>
        ))}
      </ul>
    </FileDrop>
  );
}
