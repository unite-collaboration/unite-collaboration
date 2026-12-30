import { withSubject } from "./automations.js";
import type { EntityData, EntityDataByType, EntityType } from "./entities.js";

/** The states in which nothing more is to be done, for the types that have such an end. */
export const closedStates = {
  task: ["done"],
  project: ["done"],
  opportunity: ["won", "lost"],
  proposal: ["accepted", "declined"],
} as const satisfies Partial<Record<EntityType, readonly string[]>>;

const isClosed = (type: EntityType, data: EntityData) => {
  const states: readonly string[] =
    type in closedStates ? closedStates[type as keyof typeof closedStates] : [];
  const state = "stage" in data ? data.stage : "status" in data ? data.status : "";
  return states.includes(state);
};

/**
 * Makes `closedAt` agree with the status: set while it is closed, and empty otherwise. Everyone who
 * changes data does this, so that nobody has to think of it, and two people who change the status at the
 * same time cannot leave a contradiction behind.
 */
export function withClosing<T extends EntityData>(type: EntityType, given: T, now: string): T {
  const data =
    type === "meeting" ? withStart(given) : "settledUntil" in given ? withRhythm(given) : given;
  if (type === "automation") return withSubject(data as EntityDataByType["automation"]) as T;
  if (!("closedAt" in data)) return data;
  if (!isClosed(type, data)) return data.closedAt === null ? data : { ...data, closedAt: null };
  // A clock may be wrong, but nothing was finished in the future.
  if (data.closedAt !== null && data.closedAt <= now) return data;
  return { ...data, closedAt: now };
}

/** With a time, the day follows from it. Two of them could contradict each other. */
function withStart<T extends EntityData>(given: T): T {
  const { startsAt, on } = given as T & EntityDataByType["meeting"];
  return startsAt && on ? { ...given, on: null } : given;
}

/** What comes again and again is never paid as a whole, and what comes once has no end. */
function withRhythm<T extends EntityData>(given: T): T {
  const { rhythm, recurringId, paidOn, endsOn, settledUntil } = given as T &
    EntityDataByType["income"];
  if (rhythm && !recurringId) return paidOn ? { ...given, paidOn: null } : given;
  return rhythm || endsOn || settledUntil
    ? { ...given, rhythm: null, endsOn: null, settledUntil: null }
    : given;
}
