import { hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useIsOthers } from "@/hooks/use-automations";
import { useList } from "@/hooks/use-sync";
import { useTextFiles } from "@/hooks/use-text-files";
import { t } from "@/lib/i18n";
import { FileCard } from "./file-card";
import { DropZone, FileDrop, useAddFiles } from "./file-drop";

/** All files of a record, whether its text shows them or not. They can be dropped anywhere on this part. */
export function Attachments({ target }: { target: LocalEntity }) {
  const { id, type } = target;
  // Those of an automation are a part of what it says.
  const isFixed = useIsOthers(target) && type === "automation";
  const adding = useAddFiles(id);
  const inText = useTextFiles(hasBody(type) ? type : undefined, id);
  const files = useList("file")
    .filter(({ data }) => data.targetId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const list = (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4 empty:hidden">
      {files.map((file) => (
        <li key={file.id} data-record={file.id} className="min-w-0">
          <FileCard file={file} isInText={inText.has(file.id)} />
        </li>
      ))}
    </ul>
  );
  if (isFixed) {
    return (
      <section aria-label={t("Files")} className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          {t("Only whoever made this automation can add files here.")}
        </p>
        {list}
      </section>
    );
  }
  return (
    <FileDrop {...adding} label={t("Files")}>
      <DropZone onFiles={(added) => void adding.add(added)} className="py-4" />
      {list}
    </FileDrop>
  );
}
