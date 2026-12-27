import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { documentsInside } from "@/lib/outline";
import { AddRecord } from "./add-record";
import { DocumentTable } from "./document-table";
import { Section } from "./section";

/** What is inside of a document, however deep, as in the outline of all of them. Without any, its menu makes the first. */
export function DocumentsInside({ document: { id } }: { document: LocalEntity<"document"> }) {
  const inside = documentsInside(useList("document"), id);
  if (!inside.length) return null;
  return (
    <Section
      title={t("Documents")}
      note={inside.filter(({ depth }) => depth === 0).length}
      action={<AddRecord type="document" preset={{ parentId: id }} />}
    >
      <DocumentTable
        entities={inside.map(({ item }) => item)}
        depths={new Map(inside.map(({ item, depth }) => [item.id, depth]))}
        search=""
        wholeId={id}
      />
    </Section>
  );
}
