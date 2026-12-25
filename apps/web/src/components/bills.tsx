import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { FileCard } from "./file-card";
import { DropZone, FileDrop, useAddFiles } from "./file-drop";
import { Section } from "./section";

/** The papers for an amount, right on its page: nobody should have to look for them among the details. */
export function Bills({ entity: { id, type } }: { entity: LocalEntity }) {
  const adding = useAddFiles(id);
  const files = useList("file")
    .filter(({ data }) => data.targetId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const title = type === "expense" ? t("Bill") : t("Files");
  return (
    <Section title={title}>
      <FileDrop {...adding} label={title}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4 empty:hidden">
          {files.map((file) => (
            <li key={file.id} data-record={file.id} className="min-w-0">
              <FileCard file={file} isInText={false} />
            </li>
          ))}
        </ul>
        <DropZone onFiles={(added) => void adding.add(added)} />
      </FileDrop>
    </Section>
  );
}
