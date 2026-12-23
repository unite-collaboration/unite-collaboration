import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useClient, useList } from "@/hooks/use-sync";
import { n, t } from "@/lib/i18n";
import { companiesBehind, outcomesOf, statementsAbout } from "@/lib/statements";
import { AddRecord } from "./add-record";
import { Picker } from "./picker";
import { LongField } from "./record-fields";
import { RecordRow, RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** Which need an idea meets, who has it, and what it leads to. */
export function IdeaContent({ entity }: { entity: LocalEntity }) {
  return (
    <>
      <LongField entity={entity} name="need" />
      <Outcomes id={entity.id} />
      <Statements id={entity.id} />
    </>
  );
}

function Outcomes({ id }: { id: string }) {
  const client = useClient();
  const tasks = useList("task");
  useList("project");
  useList("reference");
  const outcomes = outcomesOf(client, id);
  return (
    <Section
      title={t("What it leads to")}
      action={
        <>
          <AddRecord type="project" label={t("Project")} sourceId={id} />
          <AddRecord type="task" label={t("Task")} sourceId={id} />
        </>
      }
    >
      {outcomes.length > 0 ? (
        <TableFrame>
          <ul className="flex flex-col divide-y">
            {outcomes.map((each) => {
              const inside = tasks.filter(({ data }) => data.projectId === each.id);
              const done = inside.filter(({ data }) => data.status === "done").length;
              return (
                <RecordRow
                  key={each.id}
                  entity={each}
                  fields={["status", each.type === "task" ? "assigneeId" : "ownerId", "dueOn"]}
                >
                  {inside.length > 0 && (
                    <span className="flex items-center gap-3 pl-6 text-muted-foreground text-xs">
                      <Progress
                        value={(done / inside.length) * 100}
                        aria-label={t("Done")}
                        className="max-w-48"
                      />
                      {t("{done} of {all} done", { done, all: inside.length })}
                    </span>
                  )}
                </RecordRow>
              );
            })}
          </ul>
        </TableFrame>
      ) : (
        <p className="text-muted-foreground">
          {t("Once it is accepted, a project or a task shows how far it is.")}
        </p>
      )}
    </Section>
  );
}

function Statements({ id }: { id: string }) {
  const client = useClient();
  const [isAdding, setIsAdding] = useState(false);
  for (const each of ["feedback", "contact", "reference"] as const) useList(each);
  const statements = statementsAbout(client, id);
  const companies = companiesBehind(client, id).length;
  return (
    <Section
      title={t("What people said")}
      note={companies > 0 && n(companies, "{n} company", "{n} companies")}
      action={
        <>
          {!isAdding && (
            <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
              {t("Connect feedback")}
            </Button>
          )}
          <AddRecord
            type="feedback"
            onCreated={(feedbackId) =>
              void client.create("reference", { fromId: id, toId: feedbackId })
            }
          />
        </>
      }
    >
      {isAdding && (
        <Picker
          field={{
            kind: "link",
            to: ["feedback"],
            name: "feedback",
            label: t("Feedback"),
            required: true,
          }}
          value=""
          defaultOpen
          aria-label={t("Connect feedback")}
          onChange={({ target: { value } }) => {
            if (value && !statements.some((each) => each.id === value)) {
              void client.create("reference", { fromId: id, toId: value });
            }
            setIsAdding(false);
          }}
          onBlur={() => setIsAdding(false)}
        />
      )}
      {statements.length > 0 && (
        <TableFrame>
          <RecordRows
            entities={statements as LocalEntity[]}
            fields={["companyId", "contactId", "saidOn"]}
          />
        </TableFrame>
      )}
    </Section>
  );
}
