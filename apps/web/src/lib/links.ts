import {
  describeData,
  type Entity,
  type EntityType,
  linksOf,
  type SearchHit,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { language, t } from "./i18n";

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
  company: t("Company"),
  contact: t("Contact"),
  opportunity: t("Opportunity"),
  project: t("Project"),
  task: t("Task"),
  document: t("Document"),
  meeting: t("Meeting"),
  attendee: t("Attendee"),
  reference: t("Reference"),
  proposal: t("Proposal"),
  line_item: t("Line item"),
  recurring_payment: t("Recurring payment"),
  payment: t("Payment"),
  balance: t("Bank balance"),
  settings: t("Settings"),
  conversation: t("Conversation"),
  participant: t("Participant"),
  message: t("Message"),
  file: t("File"),
  comment: t("Comment"),
  notification: t("Notification"),
};

/** The name of a type within a sentence. */
export const nameWithin = (type: EntityType) =>
  language === "de" ? typeNames[type] : typeNames[type].toLowerCase();

/** What making one is called. Languages with genders need all of it as one text. */
export const newNames: Partial<Record<EntityType, string>> = {
  company: t("New company"),
  contact: t("New contact"),
  opportunity: t("New opportunity"),
  project: t("New project"),
  task: t("New task"),
  document: t("New document"),
  meeting: t("New meeting"),
  proposal: t("New proposal"),
  recurring_payment: t("New recurring payment"),
  payment: t("New payment"),
};
export const newNameOf = (type: EntityType) => newNames[type] ?? typeNames[type];
