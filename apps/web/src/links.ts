import {
  describeData,
  type Entity,
  type EntityType,
  linksOf,
  type SearchHit,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";

/** Types with pages of their own, by the name in the address. */
export const sections = {
  tasks: "task",
  projects: "project",
  companies: "company",
  contacts: "contact",
  opportunities: "opportunity",
  proposals: "proposal",
  meetings: "meeting",
  documents: "document",
  payments: "payment",
  "recurring-payments": "recurring_payment",
  files: "file",
} as const satisfies Record<string, EntityType>;

const sectionByType = new Map<EntityType, string>(
  Object.entries(sections).map(([section, type]) => [type, section]),
);

export const hrefOf = ({ type, id }: Pick<Entity, "type" | "id">) =>
  `#/${sectionByType.get(type) ?? "tasks"}/${id}`;

/** The page where something is shown. Comments, for example, are on that of what they are about. */
export function hrefOfPlace(client: SyncClient, hit: Pick<SearchHit, "type" | "id">): string {
  if (sectionByType.has(hit.type)) return hrefOf(hit);
  if (hit.type === "conversation") return `#/messages/${hit.id}`;
  const entity = client.get(hit.id);
  const whole = entity && linksOf(entity).find(({ kind }) => kind === "part");
  const place = whole && client.get(whole.id);
  if (!place) return "#/today";
  const href = hrefOfPlace(client, place);
  return hit.type === "comment" ? `${href}?panel=comments` : href;
}

export const sectionOf = (type: EntityType) => sectionByType.get(type);

/** Comments have no title, so they are called by what they say. */
export function titleOf(entity: Pick<Entity | LocalEntity, "data"> | undefined): string {
  if (!entity) return "";
  const { title, text } = describeData(entity.data);
  return title || text.slice(0, 80);
}

export const typeNames: Record<EntityType, string> = {
  company: "Company",
  contact: "Contact",
  opportunity: "Opportunity",
  project: "Project",
  task: "Task",
  document: "Document",
  meeting: "Meeting",
  attendee: "Attendee",
  proposal: "Proposal",
  line_item: "Line item",
  recurring_payment: "Recurring payment",
  payment: "Payment",
  balance: "Bank balance",
  settings: "Settings",
  conversation: "Conversation",
  participant: "Participant",
  message: "Message",
  file: "File",
  comment: "Comment",
  notification: "Notification",
};
