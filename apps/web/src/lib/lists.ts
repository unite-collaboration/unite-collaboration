import { type EntityDataByType, type EntityType, outlineOf } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { describeValue, type Field, fieldOf } from "./fields";
import { locale, t } from "./i18n";
import { titleOf } from "./links";
import { startOfMeeting } from "./meetings";

/** What matters most about each type, in the order people look for it. */
const columns: Partial<Record<EntityType, string[]>> = {
  task: ["status", "assigneeId", "dueOn", "projectId"],
  project: ["status", "area", "ownerId", "companyId", "goalId", "dueOn"],
  goal: ["status", "measuredBy", "summary", "targetOn", "ownerId"],
  meeting: ["startsAt", "type", "status", "companyId", "projectId"],
  idea: ["status", "product", "goalId"],
  feedback: ["companyId", "contactId", "meetingId", "saidOn", "important"],
  document: ["projectId", "companyId", "contactId"],
  company: ["kind", "industry", "region", "email", "website"],
  contact: ["companyId", "role", "email", "phone"],
  opportunity: ["stage", "companyId", "ownerId", "closesOn", "probability", "amount"],
  proposal: ["status", "companyId", "sentOn", "validUntil"],
  // Money has lists of its own, see `MoneyList`. This is for wherever else it comes up.
  invoice: ["status", "companyId", "dueOn"],
  income: ["categoryId", "dueOn", "paidOn", "amount"],
  expense: ["categoryId", "dueOn", "paidOn", "amount"],
  asset: ["status", "aboutId", "templateId"],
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
  opportunity: { by: "stage", details: ["companyId", "amount", "closesOn", "ownerId"] },
  proposal: { by: "status", details: ["companyId", "validUntil"] },
};
export const boardOf = (type: EntityType) => boards[type];

/** After everything that has a date. */
const LAST = "~";

/** The contacts nobody has met for weeks. */
export const QUIET = "quiet";

const boardAndTable = [
  { id: "", title: t("Board") },
  { id: "table", title: t("Table") },
];

/**
 * The parts a list is divided into. The first one is what people need every day, so that what is finished
 * does not get in the way.
 */
const views: { [T in EntityType]?: ViewOf<T>[] } = {
  // A project rarely changes its status: how far it is says more than a column.
  project: [
    { id: "", title: t("Cards") },
    { id: "table", title: t("Table") },
  ],
  document: [
    { id: "", title: t("Outline") },
    { id: "table", title: t("Table") },
  ],
  meeting: [
    {
      id: "",
      title: t("Upcoming"),
      shows: (data, today) => (startOfMeeting(data) ?? LAST) >= startOf(today),
    },
    {
      id: "past",
      title: t("Past"),
      shows: (data, today) => (startOfMeeting(data) ?? LAST) < startOf(today),
    },
  ],
  goal: [
    {
      id: "",
      title: t("Current"),
      shows: ({ status }) => status === "draft" || status === "active",
    },
    {
      id: "past",
      title: t("Finished"),
      shows: ({ status }) => status === "reached" || status === "dropped",
    },
  ],
  idea: [
    { id: "", title: t("Not decided yet"), shows: ({ status }) => status === "open" },
    { id: "accepted", title: t("Accepted"), shows: ({ status }) => status === "accepted" },
    { id: "dropped", title: t("Dropped"), shows: ({ status }) => status === "dropped" },
  ],
  feedback: [
    { id: "", title: t("Everything") },
    { id: "important", title: t("Important"), shows: ({ important }) => important },
  ],
  // Which ones have been quiet follows from the meetings, see `useQuiet`.
  contact: [
    { id: "", title: t("Everybody") },
    { id: QUIET, title: t("Not met for long") },
  ],
  opportunity: [...boardAndTable],
  proposal: [...boardAndTable],
};
export const viewsOf = (type: EntityType) => (views[type] ?? []) as View[];

const startOf = (day: string) => new Date(`${day}T00:00:00`).toISOString();

/** What else a list can be narrowed down to. */
const filters: Partial<Record<EntityType, string>> = {
  company: "kind",
  meeting: "type",
  project: "status",
  opportunity: "stage",
  proposal: "status",
};
export const filterOf = (type: EntityType) => filters[type];

/** What a list is narrowed down to until somebody says otherwise. A name is looked for in all of it. */
const usual: Partial<Record<EntityType, { title: string; options: string[] }>> = {
  project: { title: t("Planned and active"), options: ["planned", "active"] },
};
export const usualOf = (type: EntityType) => usual[type];

/** In the address, for a list that would leave something out otherwise. */
export const ALL = "all";

type Compare = (a: LocalEntity, b: LocalEntity) => number;
const by =
  <T extends EntityType>(read: (entity: LocalEntity<T>) => string): Compare =>
  (a, b) =>
    read(a as LocalEntity<T>).localeCompare(read(b as LocalEntity<T>));

const byTitle: Compare = (a, b) => titleOf(a).localeCompare(titleOf(b), locale);

/** The first step first, and what is finished last. */
const byStep =
  (type: EntityType, next: Compare): Compare =>
  (a, b) =>
    stepOf(type, a) - stepOf(type, b) || next(a, b);

function stepOf(type: EntityType, entity: LocalEntity) {
  const field = fieldOf(type, filterOf(type) ?? "");
  return field?.kind === "choice" ? field.options.indexOf(String(readField(entity, field))) : 0;
}

const projectRank = (project: LocalEntity) =>
  ["active", "planned", "paused", "done"].indexOf((project as LocalEntity<"project">).data.status);
const byProjectDay = by<"project">(({ data }) => data.dueOn ?? LAST);

const orders: Partial<Record<EntityType, Compare>> = {
  // What people work on comes before what is only planned.
  project: (a, b) => projectRank(a) - projectRank(b) || byProjectDay(a, b) || byTitle(a, b),
  meeting: by<"meeting">(({ data }) => startOfMeeting(data) ?? LAST),
  goal: by<"goal">(({ data }) => data.targetOn ?? LAST),
  feedback: (a, b) => dateOfFeedback(b).localeCompare(dateOfFeedback(a)),
  opportunity: byStep(
    "opportunity",
    by<"opportunity">(({ data }) => data.closesOn ?? LAST),
  ),
  proposal: byStep("proposal", (a, b) => numberOf(b) - numberOf(a)),
};
const numberOf = ({ data }: LocalEntity) =>
  (data as EntityDataByType["proposal"]).number ?? Number.MAX_SAFE_INTEGER;

const dateOfFeedback = ({ data, createdAt }: LocalEntity) =>
  (data as EntityDataByType["feedback"]).saidOn ?? createdAt;

/** What is over is looked at from the end. */
const reversed = new Set(["past"]);

/** What a list says about a record. Of a meeting without a time, it is at least the day. */
export const readField = ({ data }: LocalEntity, { name }: Pick<Field, "name">) => {
  const values = data as unknown as Record<string, unknown>;
  return name === "startsAt" ? (values.startsAt ?? values.on ?? null) : values[name];
};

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
    if (field.kind === "flag") return value ? 1 : undefined;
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

/** Two that weigh nothing at all are the same, although no number comes out of it. */
const compareWeights = (a: number, b: number) => (a === b ? 0 : b - a);

/** The records of a list, as somebody wants to see them. */
export function arrange(
  type: EntityType,
  all: readonly LocalEntity[],
  { view, only, find }: ListFilter,
  today: string,
  /** Puts what weighs more in front of everything else. */
  weightOf?: (entity: LocalEntity) => number,
) {
  const shows = viewsOf(type).find(({ id }) => id === view)?.shows;
  const field = filterOf(type);
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = (entity: LocalEntity) => {
    if (shows && !shows(entity.data as never, today)) return false;
    const values = entity.data as unknown as Record<string, unknown>;
    const wanted = only ? only !== ALL && [only] : !words.length && usualOf(type)?.options;
    if (field && wanted && !wanted.includes(String(values[field]))) return false;
    const title = titleOf(entity).toLowerCase();
    return words.every((word) => title.includes(word));
  };
  if (type === "document") {
    return outlineOf(all as readonly LocalEntity<"document">[])
      .filter(({ item }) => isWanted(item as LocalEntity))
      .map(({ item, depth }) => ({ entity: item as LocalEntity, depth: words.length ? 0 : depth }));
  }
  const sorted = all.filter(isWanted).toSorted(orders[type] ?? byTitle);
  if (weightOf) sorted.sort((a, b) => compareWeights(weightOf(a), weightOf(b)));
  if (reversed.has(view)) sorted.reverse();
  return sorted.map((entity) => ({ entity, depth: 0 }));
}
