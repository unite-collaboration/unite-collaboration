import type { LocalEntity } from "@unite/sync";
import { CircleHelpIcon, HistoryIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useClient, useEntity, useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { CreateDialog } from "./create-record";
import { Note } from "./note";
import { RecordBadge } from "./record-badge";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** Whether a decision still applies, and what it took the place of. */
export function DecisionContent({ decision }: { decision: LocalEntity<"decision"> }) {
  const { id, data } = decision;
  const client = useClient();
  const next = useEntity(data.supersededById, "decision");
  const former = useList("decision").filter((each) => each.data.supersededById === id);
  const [isReplacing, setIsReplacing] = useState(false);
  return (
    <>
      {data.status === "superseded" && (
        <Note icon={HistoryIcon} tone="amber">
          <span className="flex flex-wrap items-center gap-2">
            {next ? t("No longer applies. Instead:") : t("No longer applies.")}
            {next && (
              <a href={hrefOf(next)} data-record={next.id} className="flex min-w-0 rounded-full">
                <RecordBadge entity={next as LocalEntity} className="hover:bg-muted" />
              </a>
            )}
          </span>
        </Note>
      )}
      {data.status === "open" && (
        <Note
          icon={CircleHelpIcon}
          tone="blue"
          action={
            <Button
              size="sm"
              onClick={() => void client.update("decision", id, { status: "decided" })}
            >
              {t("Decided")}
            </Button>
          }
        >
          {t("Still open. It is shown in every daily until it is decided.")}
        </Note>
      )}
      {data.status === "decided" && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setIsReplacing(true)}
        >
          {t("Replace with a new decision")}
        </Button>
      )}
      {isReplacing && (
        <CreateDialog
          type="decision"
          preset={{ status: "decided" }}
          open
          onCreated={(newId) =>
            void client.update("decision", id, { supersededById: newId, status: "superseded" })
          }
          onOpenChange={setIsReplacing}
        />
      )}
      {former.length > 0 && (
        <Section title={t("Applied before")}>
          <TableFrame>
            <RecordRows entities={former as readonly LocalEntity[]} fields={["decidedOn"]} />
          </TableFrame>
        </Section>
      )}
    </>
  );
}
