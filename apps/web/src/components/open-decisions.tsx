import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { AddRecord } from "./add-record";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** Every question nobody has answered yet, so that a daily does not have to remember them. */
export function OpenDecisions({ meetingId }: { meetingId: string }) {
  const open = useList("decision").filter(({ data }) => data.status === "open");
  return (
    <Section
      title={t("Open questions")}
      note={open.length || undefined}
      action={
        <AddRecord
          type="decision"
          label={t("Add a question")}
          preset={{ meetingId, status: "open" }}
        />
      }
    >
      {open.length > 0 ? (
        <TableFrame>
          <RecordRows entities={open as readonly LocalEntity[]} fields={["meetingId"]} />
        </TableFrame>
      ) : (
        <p className="text-muted-foreground">{t("Everything is decided.")}</p>
      )}
    </Section>
  );
}
