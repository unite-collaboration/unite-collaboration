import {
  type Actor,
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

/** What people can comment on and attach files to. */
export const subjects = [
  "company",
  "contact",
  "opportunity",
  "project",
  "task",
  "document",
  "meeting",
  "proposal",
  "payment",
] as const satisfies EntityType[];

/** The single place that says how entities depend on each other. The database has the same rules. */
export const relations: Relations = {
  company: {},
  contact: { companyId: link("company") },
  opportunity: { companyId: link("company"), contactId: link("contact") },
  project: { companyId: link("company") },
  task: {
    projectId: member("project"),
    aboutId: link("company", "contact", "opportunity", "proposal", "meeting", "document"),
  },
  document: { projectId: link("project") },
  meeting: { companyId: link("company"), projectId: link("project") },
  attendee: { meetingId: part("meeting"), contactId: part("contact") },
  proposal: {
    opportunityId: link("opportunity"),
    companyId: link("company"),
    contactId: link("contact"),
    projectId: link("project"),
  },
  line_item: { proposalId: part("proposal") },
  payment: {
    companyId: link("company"),
    projectId: link("project"),
    proposalId: link("proposal"),
  },
  balance: {},
  file: { targetId: member(...subjects) },
  comment: { targetId: part(...subjects, "file") },
  notification: { aboutId: part(...subjects, "file"), commentId: part("comment") },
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
const HIDDEN: readonly EntityType[] = ["attendee", "notification", "balance"];
export const isSearchable = (type: EntityType) => !HIDDEN.includes(type);

/** What an entity is called and what it says, for lists and the search. */
export function describeData(data: EntityData): { title: string; text: string } {
  if ("body" in data) return { title: "", text: data.body };
  const title = "title" in data ? data.title : "name" in data ? data.name : "";
  const values = data as unknown as Record<string, unknown>;
  const text = ["role", "location", "email", "phone", "address", "website", "vatId"]
    .concat("description", "notes")
    .map((field) => values[field])
    .filter((value) => typeof value === "string" && value)
    .join("\n");
  return { title, text };
}

/** Members whose name appears after an @, such as "@Anna". Agents are called with @claude instead. */
export function mentionedIn(text: string, actors: readonly Actor[]): Actor[] {
  return findMentions(text, actors).map(({ actor }) => actor);
}

/**
 * Who can be mentioned by name. Agents of people are called as @claude, each by their own person, so
 * nobody else can have that name here.
 */
export const canBeMentioned = ({ name, ownerId, disabled }: Actor) =>
  !ownerId && !disabled && name.toLowerCase() !== "claude";

/** Where in a text members are mentioned. The longest name wins, so "@Anna Maria" is not Anna. */
export function findMentions(text: string, actors: readonly Actor[]) {
  const named = actors.filter(canBeMentioned).sort((a, b) => b.name.length - a.name.length);
  const found: { start: number; end: number; actor: Actor }[] = [];
  for (const { index } of text.matchAll(/(?<![\p{L}\p{N}_@.])@/gu)) {
    const rest = text.slice(index + 1);
    const actor = named.find(
      ({ name }) =>
        rest.slice(0, name.length).toLowerCase() === name.toLowerCase() &&
        !/^[\p{L}\p{N}_]/u.test(rest.slice(name.length)),
    );
    if (actor) found.push({ start: index, end: index + 1 + actor.name.length, actor });
  }
  return found;
}
