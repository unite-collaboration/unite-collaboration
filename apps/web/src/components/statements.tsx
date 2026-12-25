import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useClient, useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { companyBehind, ideasFrom, outcomesOf } from "@/lib/statements";
import { AddRecord } from "./add-record";
import { RecordBadge, StateName } from "./record-badge";
import { RecordRow } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** The latest ones. */
const MAX = 3;

/** What a company or a contact said about the product, and what became of it. */
export function WhatTheySaid({ entity: { id, type } }: { entity: LocalEntity }) {
  const client = useClient();
  const [isWhole, setIsWhole] = useState(false);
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
            {(isWhole ? all : all.slice(0, MAX)).map((each) => (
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
      {!isWhole && all.length > MAX && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setIsWhole(true)}>
          {t("Show more ({n})", { n: all.length - MAX })}
        </Button>
      )}
    </Section>
  );
}

const dateOf = ({ data, createdAt }: LocalEntity<"feedback">) => data.saidOn ?? createdAt;

/**
 * The ideas it led to, and the projects and tasks those led to. Each says how far it is: whoever reads this to
 * a customer must not promise what is still open.
 */
function WhatBecame({ feedbackId }: { feedbackId: string }) {
  const client = useClient();
  const ideas = ideasFrom(client, feedbackId);
  const outcomes = [...new Set(ideas.flatMap((idea) => outcomesOf(client, idea.id)))];
  if (!ideas.length) return null;
  return (
    <span className="flex flex-col gap-1.5 pl-6 text-muted-foreground text-xs">
      <Known
        title={ideas.length > 1 ? t("There are ideas about it:") : t("There is an idea about it:")}
        entities={ideas as LocalEntity[]}
      />
      {outcomes.length > 0 && <Known title={t("This led to:")} entities={outcomes} />}
    </span>
  );
}

const Known = ({ title, entities }: { title: string; entities: readonly LocalEntity[] }) => (
  <span className="flex flex-wrap items-center gap-1.5">
    {title}
    {entities.map((each) => (
      <span key={each.id} className="flex min-w-0 max-w-full items-center gap-1.5">
        <RecordBadge entity={each} />
        <span aria-hidden="true">·</span>
        <StateName entity={each} />
      </span>
    ))}
  </span>
);
