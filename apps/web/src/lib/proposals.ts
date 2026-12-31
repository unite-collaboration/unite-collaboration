import {
  addDays,
  billingOf,
  type CreateData,
  comparePositions,
  type EntityType,
  SETTINGS_ID,
  settingsDefaults,
  totalOfInvoice,
} from "@unite/contracts";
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
 * What was planned before there was a project belongs to it as well: the invoices and incomes of the proposals it comes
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
  for (const type of ["invoice", "income"] as const) {
    for (const { id, data } of client.list(type)) {
      if (data.projectId || !data.proposalId || !from.has(data.proposalId)) continue;
      void client.update(type, id, { projectId });
    }
  }
}

/** Usually, people have to be paid for it. That is a guess to begin with, and easy to change. */
export const DAYS_TO_PAY = 30;

/** What an invoice begins with. Everything else follows from who gets it. */
interface NewInvoice {
  data: CreateData<"invoice">;
  items: Omit<CreateData<"line_item">, "invoiceId" | "proposalId">[];
}

/** Makes it together with its items, and says which one it is. */
export async function writeInvoice(client: SyncClient, { data, items }: NewInvoice) {
  const known = Object.entries(data).filter(([, value]) => value !== null);
  const id = await client.create("invoice", Object.fromEntries(known) as CreateData<"invoice">);
  for (const item of items) await client.create("line_item", { ...item, invoiceId: id });
  return id;
}

/** Whom it is for, and which project it belongs to. */
export function billedTo(client: SyncClient, proposal: Proposal) {
  const { companyId, contactId } = proposal.data;
  const opportunity = opportunityOf(client, proposal);
  return {
    proposalId: proposal.id,
    companyId: companyId ?? opportunity?.data.companyId ?? null,
    contactId: contactId ?? opportunity?.data.contactId ?? null,
    projectId: projectAfter(client, proposal)?.id ?? null,
  };
}

const itemsOf = (client: SyncClient, { id }: Proposal) =>
  client
    .list("line_item")
    .filter(({ data }) => data.proposalId === id && !data.rhythm)
    .toSorted(comparePositions)
    .map(({ data }) => data);

/** All that was offered once. What was charged in advance is deducted. */
export async function invoiceForProposal(client: SyncClient, proposal: Proposal) {
  const rest = restOf(client, proposal);
  if (rest) return rest;
  const { title, discount } = proposal.data;
  const id = await writeInvoice(client, {
    data: { ...billedTo(client, proposal), title, discount },
    items: itemsOf(client, proposal).map(
      ({ title, description, quantity, unit, unitPrice, taxRate }) => ({
        title,
        description,
        quantity,
        unit,
        unitPrice,
        taxRate,
      }),
    ),
  });
  for (const advance of client.list("invoice")) {
    const { proposalId, kind, status, finalId } = advance.data;
    if (proposalId !== proposal.id || kind !== "advance") continue;
    // Who threw away the draft of a final invoice starts again.
    if (finalId && client.get(finalId)) continue;
    if (status === "cancelled") continue;
    await client.update("invoice", advance.id, { finalId: id });
  }
  return id;
}

/** If a part of it was paid or charged in another way than in advance, only what is left is charged. */
function restOf(client: SyncClient, proposal: Proposal) {
  const data = {
    income: client.list("income"),
    invoice: client.list("invoice").filter(({ data }) => data.kind !== "advance"),
    line_item: client.list("line_item"),
  };
  const other = billingOf(proposal.id, 0, data);
  if (!other.paid && !other.planned) return undefined;
  const items = itemsOf(client, proposal);
  const { taxes, gross } = totalOfInvoice(items, { ...proposal.data, taxCase: "standard" });
  const { unplanned } = billingOf(proposal.id, gross, { ...data, invoice: client.list("invoice") });
  const { title } = proposal.data;
  return writeInvoice(client, {
    data: { ...billedTo(client, proposal), title: t("Rest: {title}", { title }) },
    items: taxes.map(({ rate, net }) => ({
      title: t("What is left of “{title}”", { title }),
      quantity: 1,
      unitPrice: Math.round((net * unplanned) / gross),
      taxRate: rate,
    })),
  });
}

/** A part of it before anything is done, with the same tax as the whole. */
export function advanceForProposal(client: SyncClient, proposal: Proposal, percent: number) {
  const items = itemsOf(client, proposal);
  const { taxes } = totalOfInvoice(items, { ...proposal.data, taxCase: "standard" });
  return writeInvoice(client, {
    data: {
      ...billedTo(client, proposal),
      title: t("Advance: {title}", { title: proposal.data.title }),
      kind: "advance",
    },
    items: taxes.map(({ rate, net }) => ({
      title: t("Advance of {percent}% for “{title}”", { percent, title: proposal.data.title }),
      quantity: 1,
      unitPrice: Math.round((net * percent) / 100),
      taxRate: rate,
    })),
  });
}

/** For what was planned: all of it, or one date of what comes again and again. */
export function invoiceForIncome(client: SyncClient, income: LocalEntity<"income">, on?: string) {
  const { title, amount, tax, companyId, contactId, projectId, proposalId } = income.data;
  const net = amount - tax;
  return writeInvoice(client, {
    data: {
      title,
      companyId,
      contactId,
      projectId,
      proposalId,
      incomeId: income.id,
      incomeOn: on ?? null,
      servedFrom: on ?? null,
    },
    items: [
      {
        title,
        quantity: 1,
        unitPrice: net,
        taxRate: net ? Math.round((tax * 1000) / net) / 10 : 0,
      },
    ],
  });
}

/** What was won without a proposal is planned with what somebody has guessed, and the usual tax on top. */
export function incomeFrom(
  client: SyncClient,
  opportunity: LocalEntity<"opportunity">,
  today: string,
): NextRecord {
  const { name, amount, companyId, contactId, categoryId } = opportunity.data;
  const known = client.get(SETTINGS_ID) as LocalEntity<"settings"> | undefined;
  const { smallBusiness, taxRate } = known?.data ?? settingsDefaults;
  const tax = smallBusiness ? 0 : Math.round(((amount ?? 0) * taxRate) / 100);
  return {
    type: "income",
    preset: {
      companyId,
      contactId,
      categoryId,
      projectId: projectOf(client, opportunity.id)?.id ?? null,
    },
    suggest: {
      title: name,
      amount: (((amount ?? 0) + tax) / 100).toFixed(2),
      tax: (tax / 100).toFixed(2),
      dueOn: addDays(today, DAYS_TO_PAY),
    },
    sourceId: opportunity.id,
  };
}
