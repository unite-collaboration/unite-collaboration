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
