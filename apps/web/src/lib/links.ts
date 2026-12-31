import {
  defaultCategories,
  describeData,
  type Entity,
  type EntityType,
  inWords,
  linksOf,
  type SearchHit,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { language, t, translate } from "./i18n";

/** Types with pages of their own, by the name in the address. */
export const sections = {
  tasks: "task",
  projects: "project",
  companies: "company",
  contacts: "contact",
  opportunities: "opportunity",
  proposals: "proposal",
  goals: "goal",
  meetings: "meeting",
  automations: "automation",
  documents: "document",
  ideas: "idea",
  feedback: "feedback",
  invoices: "invoice",
  income: "income",
  expenses: "expense",
  files: "file",
  assets: "asset",
  templates: "template",
  designs: "design_system",
} as const satisfies Record<string, EntityType>;

const sectionByType = new Map<EntityType, string>(
  Object.entries(sections).map(([section, type]) => [type, section]),
);

export const hrefOf = ({ type, id }: Pick<Entity, "type" | "id">) =>
  `/${sectionByType.get(type) ?? "tasks"}/${id}`;

/** The page where something is shown. Comments, for example, are on that of what they are about. */
export function hrefOfPlace(
  client: SyncClient,
  hit: Pick<SearchHit, "type" | "id" | "at">,
): string {
  if (sectionByType.has(hit.type)) return hrefOf(hit);
  if (hit.type === "conversation") return `/messages/${hit.id}`;
  const entity = client.get(hit.id);
  const whole = entity && linksOf(entity).find(({ kind }) => kind === "part");
  const place = whole && client.get(whole.id);
  if (!place) return "/today";
  const href = hrefOfPlace(client, place);
  if (hit.type === "transcript") return hrefOfTime(place.id, hit.at);
  return hit.type === "comment" ? `${href}?panel=comments` : href;
}

/** What was said in a meeting, at a certain time if it is known. */
export const hrefOfTime = (meetingId: string, at?: number | null) =>
  `${hrefOf({ type: "meeting", id: meetingId })}?part=transcript${at == null ? "" : `&at=${at}`}`;

export const sectionOf = (type: EntityType) => sectionByType.get(type);

/** As long as nobody has renamed what a workspace starts with, everybody reads it in their own language. */
const isStarting = ({ id, title }: { id: string; title: string }) =>
  defaultCategories.some((each) => each.id === id && each.title === title);

/** Comments have no title, so they are called by what they say. */
export function titleOf(
  entity: (Pick<Entity | LocalEntity, "data"> & { id?: string }) | undefined,
): string {
  if (!entity) return "";
  if (entity.id && "isPassedOn" in entity.data) {
    const { title } = entity.data;
    return isStarting({ id: entity.id, title }) ? translate(title) : title;
  }
  const { title, text } = describeData(entity.data);
  return title || inWords(text).slice(0, 80);
}

export const typeNames: Record<EntityType, string> = {
  company: t("Company"),
  contact: t("Contact"),
  opportunity: t("Opportunity"),
  opportunity_contact: t("Person in the opportunity"),
  goal: t("Goal"),
  project: t("Project"),
  task: t("Task"),
  document: t("Document"),
  automation: t("Automation"),
  run: t("Run"),
  meeting: t("Meeting"),
  attendee: t("Attendee"),
  transcript: t("Transcript"),
  idea: t("Idea"),
  feedback: t("Feedback"),
  reference: t("Reference"),
  proposal: t("Proposal"),
  line_item: t("Line item"),
  category: t("Category"),
  invoice: t("Invoice"),
  income: t("Income"),
  expense: t("Expense"),
  settings: t("Settings"),
  view: t("Saved view"),
  conversation: t("Conversation"),
  participant: t("Participant"),
  message: t("Message"),
  file: t("File"),
  asset: t("Asset"),
  template: t("Template"),
  design_system: t("Design system"),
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
  goal: t("New goal"),
  project: t("New project"),
  task: t("New task"),
  automation: t("New automation"),
  document: t("New document"),
  meeting: t("New meeting"),
  idea: t("New idea"),
  feedback: t("New feedback"),
  proposal: t("New proposal"),
  invoice: t("New invoice"),
  income: t("New income"),
  expense: t("New expense"),
  asset: t("New asset"),
  category: t("New category"),
};
export const newNameOf = (type: EntityType) => newNames[type] ?? typeNames[type];
