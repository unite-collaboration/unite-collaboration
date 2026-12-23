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
    type === "decision" ? withDecision(given, now) : type === "meeting" ? withStart(given) : given;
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

/** What follows from what somebody says about a decision. */
function withDecision<T extends EntityData>(given: T, now: string): T {
  const data = given as T & EntityDataByType["decision"];
  const status = data.supersededById ? "superseded" : data.status;
  const decidedOn = status === "open" ? null : (data.decidedOn ?? now.slice(0, 10));
  if (status === data.status && decidedOn === data.decidedOn) return given;
  return { ...given, status, decidedOn };
}
