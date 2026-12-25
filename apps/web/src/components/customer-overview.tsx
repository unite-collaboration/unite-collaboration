import { type EntityType, invoicedIncomes } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { ReactNode } from "react";
import { useList } from "@/hooks/use-sync";
import { dayOfMoney, isInvoice } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { places } from "@/lib/navigation";
import { isOpen } from "@/lib/opportunities";
import { NextStep } from "./next-step";
import { PaymentFact } from "./payment-fact";
import { ProposalTotal } from "./proposal-total";
import { RecordRow } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";
import { TaskCount } from "./task-progress";
import { TopicPart } from "./topic";

/** Of each. The rest is in the links. */
const MAX = 4;

/** What runs with a company or a contact right now: projects, opportunities, proposals, and what is not paid yet. */
export function CustomerOverview({ entity: { id, type } }: { entity: LocalEntity }) {
  const field = type === "contact" ? "contactId" : "companyId";
  const isTheirs = ({ data }: { data: { companyId: string | null; contactId: string | null } }) =>
    data[field] === id;
  const projects = useList("project")
    .filter(isTheirs)
    .toSorted((a, b) => stepOf(a) - stepOf(b) || newest(a, b));
  const opportunities = useList("opportunity").filter(isTheirs).filter(isOpen);
  const proposals = useList("proposal").filter(isTheirs).toSorted(newest);
  const invoices = useList("invoice");
  const invoiced = invoicedIncomes(invoices);
  const open = [
    ...invoices.filter(({ data }) => data.status === "issued" || data.status === "draft"),
    ...useList("income"),
    ...useList("expense"),
  ]
    .filter(isTheirs)
    .filter((each) => isInvoice(each) || !(each.data.paidOn || invoiced.has(each.id)))
    .filter((each) => !isInvoice(each) || each.data.kind !== "cancellation")
    .toSorted((a, b) => dayOfMoney(a).localeCompare(dayOfMoney(b)));
  if (!projects.length && !opportunities.length && !proposals.length && !open.length) {
    return null;
  }
  return (
    <Section title={t("At a glance")}>
      <TableFrame>
        <Part
          title={places.projects.title}
          entities={projects}
          fields={["status", "dueOn"]}
          note={({ id }) => <TaskCount id={id} />}
        />
        <Part
          title={places.opportunities.title}
          entities={opportunities}
          fields={["stage", "amount"]}
          note={({ id }) => <NextStep id={id} className="text-xs" />}
        />
        <Part
          title={places.proposals.title}
          entities={proposals}
          fields={["status"]}
          note={(entity) => <ProposalTotal proposal={entity} />}
        />
        <Part
          title={t("Not paid yet")}
          entities={open}
          fields={[]}
          note={(entity) => <PaymentFact entity={entity} />}
        />
      </TableFrame>
    </Section>
  );
}

const steps = ["active", "planned", "paused", "done"];
const stepOf = ({ data }: LocalEntity<"project">) => steps.indexOf(data.status);
const newest = (a: LocalEntity<EntityType>, b: LocalEntity<EntityType>) =>
  b.createdAt.localeCompare(a.createdAt);

interface PartProps {
  title: string;
  entities: readonly LocalEntity<EntityType>[];
  fields: string[];
  /** What follows from others, below the title. */
  note: (entity: LocalEntity) => ReactNode;
}

function Part({ title, entities, fields, note }: PartProps) {
  if (!entities.length) return null;
  const hidden = entities.length - MAX;
  return (
    <TopicPart title={title} count={entities.length}>
      <ul className="flex flex-col divide-y">
        {(entities as readonly LocalEntity[]).slice(0, MAX).map((entity) => (
          <RecordRow key={entity.id} entity={entity} fields={fields}>
            <span className="pl-6 text-muted-foreground text-xs empty:hidden">{note(entity)}</span>
          </RecordRow>
        ))}
        {hidden > 0 && (
          <li className="px-4 py-2 text-muted-foreground text-xs">
            {t("{n} more under Links", { n: hidden })}
          </li>
        )}
      </ul>
    </TopicPart>
  );
}
