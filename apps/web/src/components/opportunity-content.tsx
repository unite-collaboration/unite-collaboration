import { type ContactRole, contactRoles } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowRightIcon, TrophyIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useClient, useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { useUnplanned } from "@/hooks/use-unplanned";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { isOpen, projectFrom, projectOf, tasksAbout } from "@/lib/opportunities";
import { bringPayments, incomeFrom } from "@/lib/proposals";
import { AddRecord } from "./add-record";
import { AddTask } from "./add-task";
import { LinkButton } from "./link-button";
import { NextStep } from "./next-step";
import { Note } from "./note";
import { Proposals } from "./opportunity-proposals";
import { Picker } from "./picker";
import { QuietInput } from "./quiet-input";
import { RecordIcon } from "./record-badge";
import { LongField } from "./record-fields";
import { RecordTable } from "./record-table";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

type Opportunity = LocalEntity<"opportunity">;

/** Where it stands, what happens next, and who has a say in it. */
export function OpportunityContent({ opportunity }: { opportunity: Opportunity }) {
  return (
    <>
      {opportunity.data.stage === "won" && <Won opportunity={opportunity} />}
      <LongField
        entity={opportunity as LocalEntity}
        name="summary"
        placeholder={t("Two or three sentences: where it stands, and what is in the way")}
      />
      <NextTasks opportunity={opportunity} />
      <Proposals opportunity={opportunity} />
      <People opportunityId={opportunity.id} />
    </>
  );
}

/** What was won becomes a project, which begins with what is known already. */
function Won({ opportunity }: { opportunity: Opportunity }) {
  const client = useClient();
  useList("project");
  const project = projectOf(client, opportunity.id);
  const unplanned = useUnplanned();
  const today = useToday();
  const isUnplanned = unplanned.some(({ entity }) => entity.id === opportunity.id);
  const proposal = unplanned.find(
    ({ entity }) => (entity.data as { opportunityId?: string }).opportunityId === opportunity.id,
  )?.entity;
  return (
    <Note
      icon={TrophyIcon}
      tone="green"
      action={
        <div className="flex flex-wrap gap-2">
          {isUnplanned && (
            <AddRecord {...incomeFrom(client, opportunity, today)} label={t("Plan the income")} />
          )}
          {proposal && (
            <LinkButton size="sm" variant="outline" href={hrefOf(proposal)}>
              {t("Charge the proposal")}
            </LinkButton>
          )}
          {project ? (
            <LinkButton size="sm" variant="outline" href={hrefOf(project)}>
              {t("Go to the project")}
              <ArrowRightIcon data-icon="inline-end" />
            </LinkButton>
          ) : (
            <AddRecord
              type="project"
              label={t("Start the project")}
              preset={projectFrom(opportunity)}
              suggest={{ name: opportunity.data.name }}
              onCreated={(projectId) => bringPayments(client, projectId)}
              isMain
            />
          )}
        </div>
      }
    >
      {project ? t("Won. It goes on in “{title}”.", { title: titleOf(project) }) : t("Won.")}
    </Note>
  );
}

function NextTasks({ opportunity }: { opportunity: Opportunity }) {
  const { id } = opportunity;
  const client = useClient();
  useList("task");
  useList("reference");
  const tasks = tasksAbout(client, id);
  const open = tasks.filter(({ data }) => data.status !== "done");
  return (
    <Section
      title={isOpen(opportunity) ? t("Next step") : t("Tasks")}
      note={isOpen(opportunity) && !open.length ? <NextStep id={id} /> : undefined}
    >
      {tasks.length > 0 && (
        <RecordTable
          type="task"
          entities={
            [
              ...open.toSorted((a, b) => (a.data.dueOn ?? "~").localeCompare(b.data.dueOn ?? "~")),
              ...tasks.filter(({ data }) => data.status === "done"),
            ] as readonly LocalEntity[]
          }
          columns={["status", "assigneeId", "dueOn"]}
        />
      )}
      <AddTask
        onAdd={(title) =>
          client.create("task", {
            title,
            aboutId: id,
            ...(opportunity.data.ownerId && {
              status: "next",
              assigneeId: opportunity.data.ownerId,
            }),
          })
        }
      />
    </Section>
  );
}

/** Of every kind there can be several, or nobody yet. That is worth seeing before it matters. */
function People({ opportunityId }: { opportunityId: string }) {
  const client = useClient();
  const people = useList("opportunity_contact").filter(
    ({ data }) => data.opportunityId === opportunityId,
  );
  const [isAdding, setIsAdding] = useState(false);
  const contact = fieldOf("opportunity_contact", "contactId");
  const order = ([role]: ContactRole[]) =>
    role ? contactRoles.indexOf(role) : contactRoles.length;
  const missing = people.length > 0 && !people.some(({ data }) => data.roles.includes("decider"));
  const roles = fieldOf("opportunity_contact", "roles");
  const note = fieldOf("opportunity_contact", "note");

  return (
    <Section
      title={t("Who has a say")}
      note={missing && t("Nobody who decides yet")}
      action={
        !isAdding && (
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            {t("Add somebody")}
          </Button>
        )
      }
    >
      {people.length > 0 && (
        <TableFrame>
          <ul className="flex flex-col divide-y">
            {people
              .toSorted((a, b) => order(a.data.roles) - order(b.data.roles))
              .map((each) => {
                const person = client.get(each.data.contactId);
                return (
                  <li key={each.id} className="flex flex-wrap items-center gap-x-2 px-2 py-1">
                    {person && (
                      <a
                        href={hrefOf(person)}
                        data-record={person.id}
                        className="flex min-w-32 flex-1 items-center gap-2 rounded-lg px-2 py-1 font-medium outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <RecordIcon entity={person} />
                        <span className="truncate">{titleOf(person)}</span>
                      </a>
                    )}
                    {roles && (
                      <div className="w-40 shrink-0">
                        <QuietInput entity={each as LocalEntity} field={roles} />
                      </div>
                    )}
                    {note && (
                      <div className="min-w-28 flex-1">
                        <QuietInput entity={each as LocalEntity} field={note} />
                      </div>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground"
                      aria-label={t("Remove {name}", { name: titleOf(person) })}
                      onClick={() => void client.delete("opportunity_contact", each.id)}
                    >
                      <XIcon />
                    </Button>
                  </li>
                );
              })}
          </ul>
        </TableFrame>
      )}
      {!people.length && !isAdding && (
        <p className="text-muted-foreground">{t("Who decides, supports or objects.")}</p>
      )}
      {isAdding && contact && (
        <Picker
          field={{ ...contact, required: true }}
          value=""
          defaultOpen
          aria-label={t("Add somebody")}
          onChange={({ target }) => {
            const contactId = target.value;
            const isThere = people.some(({ data }) => data.contactId === contactId);
            if (contactId && !isThere) {
              void client.create("opportunity_contact", { opportunityId, contactId });
            }
            setIsAdding(false);
          }}
          onBlur={() => setIsAdding(false)}
        />
      )}
    </Section>
  );
}
