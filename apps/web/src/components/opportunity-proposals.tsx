import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { isOpen } from "@/lib/opportunities";
import { AddRecord } from "./add-record";
import { ProposalTotal } from "./proposal-total";
import { RecordRow } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** What was offered, and the way to the next one. */
export function Proposals({ opportunity }: { opportunity: LocalEntity<"opportunity"> }) {
  const { id, data } = opportunity;
  const proposals = useList("proposal").filter((each) => each.data.opportunityId === id);
  if (!proposals.length && !isOpen(opportunity)) return null;
  return (
    <Section
      title={t("Proposals")}
      action={
        <AddRecord
          type="proposal"
          preset={{ opportunityId: id, companyId: data.companyId, contactId: data.contactId }}
          suggest={{ title: data.name }}
        />
      }
    >
      {proposals.length > 0 ? (
        <TableFrame>
          <ul className="flex flex-col divide-y">
            {(proposals as LocalEntity[]).map((each) => (
              <RecordRow
                key={each.id}
                entity={each}
                fields={["status", "validUntil"]}
                action={
                  <span className="shrink-0 pr-2 tabular-nums">
                    <ProposalTotal proposal={each} />
                  </span>
                }
              />
            ))}
          </ul>
        </TableFrame>
      ) : (
        <p className="text-muted-foreground">{t("Nothing is offered yet.")}</p>
      )}
    </Section>
  );
}
