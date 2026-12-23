import { type EntityDataByType, type EntityType, outlineOf } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { describeValue, type Field, fieldOf } from "./fields";
import { locale, t } from "./i18n";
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

interface BoardOf {
  /** The field that says in which column something is. */
  by: string;
  details: string[];
}

/** What goes through steps is a board first. */
const boards: Partial<Record<EntityType, BoardOf>> = {
  project: { by: "status", details: ["companyId", "dueOn", "ownerId"] },
  opportunity: { by: "stage", details: ["companyId", "amount", "closesOn", "ownerId"] },
  proposal: { by: "status", details: ["companyId", "validUntil"] },
};
export const boardOf = (type: EntityType) => boards[type];

const boardAndTable = [
  { id: "", title: t("Board") },
  { id: "table", title: t("Table") },
];

/**
 * The parts a list is divided into. The first one is what people need every day, so that what is finished
 * does not get in the way.
 */
const views: { [T in EntityType]?: ViewOf<T>[] } = {
  project: [...boardAndTable],
  document: [
    { id: "", title: t("Outline") },
    { id: "table", title: t("Table") },
  ],
  meeting: [
    {
      id: "",
      title: t("Upcoming"),
      shows: ({ startsAt }, today) => !startsAt || new Date(startsAt) >= startOf(today),
    },
    {
      id: "past",
      title: t("Past"),
      shows: ({ startsAt }, today) => !!startsAt && new Date(startsAt) < startOf(today),
    },
  ],
  opportunity: [...boardAndTable],
  proposal: [...boardAndTable],
  payment: [
    { id: "", title: t("Unpaid"), shows: ({ paidOn }) => !paidOn },
    { id: "paid", title: t("Paid"), shows: ({ paidOn }) => !!paidOn },
  ],
};
export const viewsOf = (type: EntityType) => (views[type] ?? []) as View[];

const startOf = (day: string) => new Date(`${day}T00:00:00`);

/** What else a list can be narrowed down to. */
const filters: Partial<Record<EntityType, string>> = {
  company: "kind",
  project: "status",
  opportunity: "stage",
  proposal: "status",
  payment: "direction",
  recurring_payment: "direction",
};
export const filterOf = (type: EntityType) => filters[type];

type Compare = (a: LocalEntity, b: LocalEntity) => number;
const by =
  <T extends EntityType>(read: (entity: LocalEntity<T>) => string): Compare =>
  (a, b) =>
    read(a as LocalEntity<T>).localeCompare(read(b as LocalEntity<T>));

const byTitle: Compare = (a, b) => titleOf(a).localeCompare(titleOf(b), locale);
const LAST = "~";

/** The first step first, and what is finished last. */
const byStep =
  (type: EntityType, next: Compare): Compare =>
  (a, b) =>
    stepOf(type, a) - stepOf(type, b) || next(a, b);

function stepOf(type: EntityType, entity: LocalEntity) {
  const field = fieldOf(type, boardOf(type)?.by ?? "");
  return field?.kind === "choice" ? field.options.indexOf(String(readField(entity, field))) : 0;
}

const orders: Partial<Record<EntityType, Compare>> = {
  project: byStep("project", byTitle),
  meeting: by<"meeting">(({ data }) => data.startsAt ?? LAST),
  opportunity: byStep(
    "opportunity",
    by<"opportunity">(({ data }) => data.closesOn ?? LAST),
  ),
  proposal: byStep("proposal", (a, b) => numberOf(b) - numberOf(a)),
  payment: by<"payment">(({ data }) => data.paidOn ?? data.dueOn),
};
const numberOf = ({ data }: LocalEntity) =>
  (data as EntityDataByType["proposal"]).number ?? Number.MAX_SAFE_INTEGER;

/** What is over is looked at from the end. */
const reversed = new Set(["past", "paid"]);

const readField = ({ data }: LocalEntity, { name }: Field) =>
  (data as unknown as Record<string, unknown>)[name];

/** By any field, the way people read it. What has no value comes last, in both directions. */
export function sortBy(
  client: SyncClient,
  entities: readonly LocalEntity[],
  field: Field,
  isDescending: boolean,
): LocalEntity[] {
  const keyOf = (entity: LocalEntity) => {
    const value = readField(entity, field);
    if (value === null || value === undefined || value === "") return undefined;
    if (field.kind === "choice") return field.options.indexOf(String(value));
    if (typeof value === "number") return value;
    const isTime = field.kind === "day" || field.kind === "moment";
    return isTime ? String(value) : describeValue(client, field, value).toLowerCase() || undefined;
  };
  const compare = (a: string | number, b: string | number) =>
    typeof a === "number" && typeof b === "number"
      ? a - b
      : String(a).localeCompare(String(b), locale);
  return entities
    .map((entity) => ({ entity, key: keyOf(entity) }))
    .sort((a, b) => {
      if (a.key === undefined || b.key === undefined) {
        return Number(a.key === undefined) - Number(b.key === undefined);
      }
      return isDescending ? compare(b.key, a.key) : compare(a.key, b.key);
    })
    .map(({ entity }) => entity);
}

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
