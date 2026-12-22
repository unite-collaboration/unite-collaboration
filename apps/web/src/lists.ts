import {
  type EntityDataByType,
  type EntityType,
  opportunityStages,
  outlineOf,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { titleOf } from "./links";

/** What matters most about each type, in the order people look for it. */
const columns: Partial<Record<EntityType, string[]>> = {
  task: ["status", "assigneeId", "dueOn", "projectId"],
  project: ["status", "ownerId", "companyId", "dueOn"],
  meeting: ["startsAt", "status", "companyId", "projectId"],
  document: ["projectId", "companyId", "contactId"],
  company: ["kind", "email", "phone", "website"],
  contact: ["companyId", "role", "email", "phone"],
  opportunity: ["stage", "companyId", "ownerId", "closesOn", "probability", "amount"],
  proposal: ["status", "companyId", "sentOn", "validUntil"],
  payment: ["direction", "category", "dueOn", "paidOn", "amount"],
  recurring_payment: ["direction", "category", "rhythm", "startsOn", "amount"],
};
export const columnsOf = (type: EntityType) => columns[type] ?? [];

interface View {
  id: string;
  title: string;
  shows?: (data: never, today: string) => boolean;
}

type ViewOf<T extends EntityType> = Omit<View, "shows"> & {
  shows?: (data: EntityDataByType[T], today: string) => boolean;
};

/**
 * The parts a list is divided into. The first one is what people need every day, so that what is finished
 * does not get in the way.
 */
const views: { [T in EntityType]?: ViewOf<T>[] } = {
  project: [
    { id: "", title: "Open", shows: ({ status }) => status !== "done" },
    { id: "done", title: "Done", shows: ({ status }) => status === "done" },
  ],
  meeting: [
    {
      id: "",
      title: "Upcoming",
      shows: ({ startsAt }, today) => !startsAt || new Date(startsAt) >= startOf(today),
    },
    {
      id: "past",
      title: "Past",
      shows: ({ startsAt }, today) => !!startsAt && new Date(startsAt) < startOf(today),
    },
  ],
  opportunity: [
    { id: "", title: "Board" },
    { id: "table", title: "Table" },
  ],
  proposal: [
    { id: "", title: "Open", shows: ({ status }) => status === "draft" || status === "sent" },
    {
      id: "closed",
      title: "Closed",
      shows: ({ status }) => status === "accepted" || status === "declined",
    },
  ],
  payment: [
    { id: "", title: "Open", shows: ({ paidOn }) => !paidOn },
    { id: "paid", title: "Paid", shows: ({ paidOn }) => !!paidOn },
  ],
};
export const viewsOf = (type: EntityType) => (views[type] ?? []) as View[];

const startOf = (day: string) => new Date(`${day}T00:00:00`);

/** What else a list can be narrowed down to. */
const filters: Partial<Record<EntityType, string>> = {
  company: "kind",
  payment: "direction",
  recurring_payment: "direction",
};
export const filterOf = (type: EntityType) => filters[type];

type Compare = (a: LocalEntity, b: LocalEntity) => number;
const by =
  <T extends EntityType>(read: (entity: LocalEntity<T>) => string): Compare =>
  (a, b) =>
    read(a as LocalEntity<T>).localeCompare(read(b as LocalEntity<T>));

const byTitle: Compare = (a, b) => titleOf(a).localeCompare(titleOf(b));
const LAST = "~";

const orders: Partial<Record<EntityType, Compare>> = {
  meeting: by<"meeting">(({ data }) => data.startsAt ?? LAST),
  opportunity: (a, b) =>
    stageOf(a) - stageOf(b) || by<"opportunity">(({ data }) => data.closesOn ?? LAST)(a, b),
  proposal: (a, b) => numberOf(b) - numberOf(a),
  payment: by<"payment">(({ data }) => data.paidOn ?? data.dueOn),
};
const stageOf = ({ data }: LocalEntity) =>
  opportunityStages.indexOf((data as EntityDataByType["opportunity"]).stage);
const numberOf = ({ data }: LocalEntity) =>
  (data as EntityDataByType["proposal"]).number ?? Number.MAX_SAFE_INTEGER;

/** What is over is looked at from the end. */
const reversed = new Set(["past", "paid"]);

export interface ListFilter {
  view: string;
  only: string;
  find: string;
}

/** The records of a list, as somebody wants to see them. */
export function arrange(
  type: EntityType,
  all: readonly LocalEntity[],
  { view, only, find }: ListFilter,
  today: string,
) {
  const shows = viewsOf(type).find(({ id }) => id === view)?.shows;
  const field = filterOf(type);
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = (entity: LocalEntity) => {
    if (shows && !shows(entity.data as never, today)) return false;
    const values = entity.data as unknown as Record<string, unknown>;
    if (field && only && values[field] !== only) return false;
    const title = titleOf(entity).toLowerCase();
    return words.every((word) => title.includes(word));
  };
  if (type === "document") {
    return outlineOf(all as readonly LocalEntity<"document">[])
      .filter(({ item }) => isWanted(item as LocalEntity))
      .map(({ item, depth }) => ({ entity: item as LocalEntity, depth: words.length ? 0 : depth }));
  }
  const sorted = all.filter(isWanted).toSorted(orders[type] ?? byTitle);
  if (reversed.has(view)) sorted.reverse();
  return sorted.map((entity) => ({ entity, depth: 0 }));
}
