import type { LocalEntity } from "@unite/sync";
import { useClient, useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { companyBehind, ideasFrom, outcomesOf } from "@/lib/statements";
import { AddRecord } from "./add-record";
import { RecordBadge } from "./record-badge";
import { RecordRow } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** What a company or a contact said about the product, and what became of it. */
export function WhatTheySaid({ entity: { id, type } }: { entity: LocalEntity }) {
  const client = useClient();
  // What became of it changes with any of these.
  for (const each of ["contact", "reference", "idea", "task", "project"] as const) useList(each);
  const all = useList("feedback")
    .filter(
      (each) => (type === "contact" ? each.data.contactId : companyBehind(client, each)) === id,
    )
    .toSorted((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return (
    <Section
      title={t("What they said")}
      note={all.length || undefined}
      action={
        <AddRecord
          type="feedback"
          label={t("Add feedback")}
          preset={{ [type === "contact" ? "contactId" : "companyId"]: id }}
        />
      }
    >
      {all.length > 0 && (
        <TableFrame>
          <ul className="flex flex-col divide-y">
            {all.map((each) => (
              <RecordRow
                key={each.id}
                entity={each as LocalEntity}
                fields={[type === "contact" ? "meetingId" : "contactId", "saidOn"]}
              >
                <WhatBecame feedbackId={each.id} />
              </RecordRow>
            ))}
          </ul>
        </TableFrame>
      )}
    </Section>
  );
}

const dateOf = ({ data, createdAt }: LocalEntity<"feedback">) => data.saidOn ?? createdAt;

/** The ideas it led to, and the projects and tasks those led to. */
function WhatBecame({ feedbackId }: { feedbackId: string }) {
  const client = useClient();
  const ideas = ideasFrom(client, feedbackId);
  const found = ideas.flatMap((idea) => [idea as LocalEntity, ...outcomesOf(client, idea.id)]);
  if (!found.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5 pl-6 text-muted-foreground text-xs">
      {t("Became of it")}
      {[...new Set(found)].map((each) => (
        <RecordBadge key={each.id} entity={each} />
      ))}
    </span>
  );
}
