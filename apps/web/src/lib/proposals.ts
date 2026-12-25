import { addDays, type EntityType } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { t } from "./i18n";
import { titleOf } from "./links";
import { projectOf, tasksAbout } from "./opportunities";

type Proposal = LocalEntity<"proposal">;

/** Something that usually comes next, as far as it is known. What is suggested can be changed first. */
export interface NextRecord {
  type: EntityType;
  preset: Record<string, unknown>;
  suggest?: Record<string, string>;
  sourceId?: string;
}

/** Long enough to decide, and short enough not to be forgotten. */
const PATIENCE_DAYS = 7;

export const opportunityOf = (client: SyncClient, { data }: Proposal) =>
  client.get(data.opportunityId ?? "") as LocalEntity<"opportunity"> | undefined;

/** The project a proposal led to, also if somebody began it from the opportunity. */
export const projectAfter = (client: SyncClient, proposal: Proposal) =>
  (client.get(proposal.data.projectId ?? "") as LocalEntity<"project"> | undefined) ??
  (proposal.data.opportunityId ? projectOf(client, proposal.data.opportunityId) : undefined);

export const openTasksAbout = (client: SyncClient, id: string) =>
  tasksAbout(client, id).filter(({ data }) => data.status !== "done");

/** Waits for an answer, so that it is under Today on the day to ask again. It counts for the opportunity, too. */
export function followUp(
  client: SyncClient,
  proposal: Proposal,
  assigneeId: string | null,
  today: string,
): NextRecord {
  const { title, opportunityId, contactId, companyId, validUntil } = proposal.data;
  const usual = addDays(today, PATIENCE_DAYS);
  const isShort = validUntil !== null && validUntil > today && validUntil < usual;
  return {
    type: "task",
    preset: {
      aboutId: opportunityId ?? proposal.id,
      status: "waiting",
      assigneeId,
      dueOn: isShort ? validUntil : usual,
      waitingFor: titleOf(client.get(contactId ?? "")) || titleOf(client.get(companyId ?? "")),
    },
    suggest: { title: t("Follow up on “{title}”", { title }) },
    ...(opportunityId && { sourceId: proposal.id }),
  };
}

/** What a project knows from the proposal that was accepted. */
export function projectFromProposal(client: SyncClient, proposal: Proposal): NextRecord {
  const { title, opportunityId, companyId, contactId } = proposal.data;
  const opportunity = opportunityOf(client, proposal);
  return {
    type: "project",
    preset: {
      opportunityId,
      companyId: companyId ?? opportunity?.data.companyId ?? null,
      contactId: contactId ?? opportunity?.data.contactId ?? null,
      ownerId: opportunity?.data.ownerId ?? null,
    },
    suggest: { name: opportunity?.data.name ?? title },
  };
}

/**
 * What was planned before there was a project belongs to it as well: the payments of the proposals it comes
 * from. Those that have a project already keep it.
 */
export function bringPayments(client: SyncClient, projectId: string) {
  const project = client.get(projectId) as LocalEntity<"project"> | undefined;
  const opportunityId = project?.data.opportunityId;
  const from = new Set(
    client
      .list("proposal")
      .filter(
        ({ data }) =>
          data.projectId === projectId ||
          (opportunityId && data.opportunityId === opportunityId && data.status === "accepted"),
      )
      .map(({ id }) => id),
  );
  for (const type of ["payment", "recurring_payment"] as const) {
    for (const { id, data } of client.list(type)) {
      if (data.projectId || !data.proposalId || !from.has(data.proposalId)) continue;
      void client.update(type, id, { projectId });
    }
  }
}

/** Usually, people have to be paid for it. That is a guess to begin with, and easy to change. */
export const DAYS_TO_PAY = 30;

/** The first payment that is still to come and that nobody has a task for, such as sending the invoice. */
export const paymentToInvoice = (client: SyncClient, payments: readonly LocalEntity<"payment">[]) =>
  payments
    .filter(({ id, data }) => {
      const isOpen = data.direction === "in" && !data.paidOn && data.amount > 0;
      return isOpen && !tasksAbout(client, id).length;
    })
    .toSorted((a, b) => a.data.dueOn.localeCompare(b.data.dueOn))[0];

/** Nobody pays without an invoice. It goes out early enough for the day the money is planned for. */
export function sendInvoice(
  { id, data }: LocalEntity<"payment">,
  assigneeId: string | null,
  today: string,
): NextRecord {
  const early = addDays(data.dueOn, -DAYS_TO_PAY);
  return {
    type: "task",
    preset: {
      aboutId: id,
      projectId: data.projectId,
      status: "next",
      assigneeId,
      dueOn: early > today ? early : today,
    },
    suggest: { title: t("Send the invoice for “{title}”", { title: data.title }) },
  };
}
