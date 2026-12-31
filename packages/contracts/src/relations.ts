import { wordsOfConfig } from "./assets.js";
import {
  assetSubjects,
  automationTypes,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  entityTypes,
} from "./entities.js";

/**
 * What happens to an entity when what it points to is deleted.
 *
 * - `part`: it makes no sense without the other one. It goes into the trash with it, comes back with it,
 *   and is erased with it. It cannot be restored alone, so that brings the other one back as well.
 * - `member`: it goes into the trash with it and comes back with it, but it could also stand alone. So it
 *   can be restored alone, and what was not deleted together stays when the other one is erased.
 * - `link`: it stands on its own. Nothing happens to it: links to something in the trash are simply not
 *   shown, and work again after it is restored. Only when the other one is erased, the field is emptied.
 *
 * Links and members can always be empty: a contact needs no company, and a task no project. Only a part
 * has to belong to something. Whatever can belong to a company can belong to a contact instead.
 *
 * That way nothing ever has to be kept because something else depends on it. If in doubt, it is a
 * `link`: too much left over is better than too much gone.
 */
export interface Relation {
  to: readonly EntityType[];
  kind: "part" | "member" | "link";
}

type Relations = {
  [T in EntityType]: { [Field in keyof EntityDataByType[T]]?: Relation };
};

const link = (...to: EntityType[]): Relation => ({ to, kind: "link" });
const part = (...to: EntityType[]): Relation => ({ to, kind: "part" });

const member = (...to: EntityType[]): Relation => ({ to, kind: "member" });

/** What people can comment on, attach files to, and refer to. */
export const subjects = [
  "company",
  "contact",
  "opportunity",
  "project",
  "task",
  "document",
  "meeting",
  "proposal",
  "invoice",
  "income",
  "expense",
  "goal",
  "idea",
  "feedback",
  "automation",
  "asset",
] as const satisfies EntityType[];

/** The single place that says how entities depend on each other. The database has the same rules. */
export const relations: Relations = {
  company: {},
  contact: { companyId: link("company") },
  opportunity: {
    companyId: link("company"),
    contactId: link("contact"),
    categoryId: link("category"),
  },
  opportunity_contact: { opportunityId: part("opportunity"), contactId: part("contact") },
  goal: {},
  project: {
    companyId: link("company"),
    contactId: link("contact"),
    goalId: link("goal"),
    opportunityId: link("opportunity"),
  },
  task: {
    projectId: member("project"),
    // A subtask can also be taken out and stand alone.
    parentId: member("task"),
    previousId: link("task"),
    aboutId: link(
      "company",
      "contact",
      "opportunity",
      "proposal",
      "meeting",
      "document",
      "invoice",
      "income",
      "expense",
      "goal",
      "idea",
      "feedback",
      "automation",
      "asset",
    ),
  },
  document: {
    parentId: member("document"),
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
    // Documents belong to each other by `parentId`.
    aboutId: link(...subjects.filter((type) => type !== "document")),
  },
  meeting: {
    companyId: link("company"),
    opportunityId: link("opportunity"),
    projectId: link("project"),
  },
  attendee: { meetingId: part("meeting"), contactId: part("contact") },
  transcript: { meetingId: part("meeting") },
  idea: { goalId: link("goal") },
  feedback: {
    companyId: link("company"),
    contactId: link("contact"),
    meetingId: link("meeting"),
  },
  automation: {},
  // What it was about can go. That Claude did something stays.
  run: {
    automationId: part("automation"),
    aboutId: link(...automationTypes),
  },
  // Any record can refer to any number of others. Both show it, and it goes with either of them.
  reference: { fromId: part(...subjects), toId: part(...subjects) },
  proposal: {
    opportunityId: link("opportunity"),
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
    categoryId: link("category"),
    layoutId: link("asset"),
  },
  // What was really paid stays true without the plan.
  income: {
    recurringId: link("income"),
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
    proposalId: link("proposal"),
    categoryId: link("category"),
  },
  expense: {
    recurringId: link("expense"),
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
    categoryId: link("category"),
  },
  // What is on an issued invoice stays there, whatever is deleted. Only a draft can be deleted itself.
  invoice: {
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
    proposalId: link("proposal"),
    incomeId: link("income"),
    categoryId: link("category"),
    finalId: link("invoice"),
    cancelsId: link("invoice"),
    layoutId: link("asset"),
  },
  line_item: { proposalId: part("proposal"), invoiceId: part("invoice") },
  settings: {
    logoId: link("file"),
    invoiceTemplateId: link("template"),
    proposalTemplateId: link("template"),
  },
  // What was in it stands without one, unless somebody has moved it into another.
  category: {},
  design_system: {},
  // Each asset keeps the releases it was made with, so it can always be drawn again.
  template: { designSystemId: link("design_system") },
  asset: { templateId: link("template"), aboutId: link(...assetSubjects) },
  view: {},
  conversation: {},
  participant: { conversationId: part("conversation") },
  message: { conversationId: part("conversation"), replyToId: link("message") },
  file: { targetId: member(...subjects, "message") },
  comment: { targetId: part(...subjects, "file"), parentId: part("comment") },
  notification: {
    aboutId: part(...subjects, "file", "conversation"),
    commentId: part("comment", "message"),
  },
};

export interface NamedRelation extends Relation {
  type: EntityType;
  field: string;
}

export const allRelations: readonly NamedRelation[] = entityTypes.flatMap((type) =>
  Object.entries(relations[type]).map(([field, relation]) => ({ type, field, ...relation })),
);

/** What an entity points to. */
export function linksOf({ type, data }: Pick<Entity, "type" | "data">) {
  const values = data as unknown as Record<string, unknown>;
  return Object.entries(relations[type]).flatMap(([field, relation]) => {
    const id = values[field];
    return typeof id === "string" ? [{ field, id, ...(relation as Relation) }] : [];
  });
}

/** Types that make sense only as a part of something else, so they are not searched or listed. */
const HIDDEN: readonly EntityType[] = [
  "run",
  "attendee",
  "opportunity_contact",
  "reference",
  "participant",
  "notification",
  "settings",
  "category",
  "view",
];
export const isSearchable = (type: EntityType) => !HIDDEN.includes(type);

/** What an entity is called and what it says, for lists and the search. */
export function describeData(data: EntityData): { title: string; text: string } {
  if ("body" in data) return { title: "", text: data.body };
  if ("templateRelease" in data)
    return { title: data.title, text: wordsOfConfig(data.config).join("\n") };
  const title =
    "title" in data
      ? data.title
      : "statement" in data
        ? data.statement
        : "name" in data
          ? (data.name ?? "")
          : "";
  const values = data as unknown as Record<string, unknown>;
  const text = ["role", "location", "email", "phone", "address", "website", "vatId"]
    .concat("description", "summary", "trigger", "lostReason", "industry", "region")
    .concat("need", "product", "measuredBy", "source", "waitingFor", "note")
    .concat("number", "reference")
    .map((field) => values[field])
    .filter((value) => typeof value === "string" && value)
    .join("\n");
  return { title, text };
}
