import {
  type Actor,
  type Entity,
  type EntityDataByType,
  type TaskRhythm,
  taskStatuses,
} from "./entities.js";
import { addDays, addMonths } from "./money.js";
import { comparePositions } from "./order.js";

type Task = Pick<Entity<"task">, "id" | "data">;

/**
 * Whom somebody can give a task: every person, but no Claude except their own. It would work on the
 * subscription of its person, with access to what only they can see.
 */
export const canAssignTo = (
  assignee: Pick<Actor, "ownerId">,
  by: Pick<Actor, "id" | "ownerId">,
): boolean => !assignee.ownerId || assignee.ownerId === (by.ownerId ?? by.id);

/**
 * Whether somebody made a task for somebody else to do, themselves or through their Claude. What others made does
 * not count, also if somebody passed it on.
 */
export function isGivenBy(
  { createdBy, data }: Pick<Entity<"task">, "createdBy" | "data">,
  by: Pick<Actor, "id">,
  actors: readonly Pick<Actor, "id" | "ownerId">[],
): boolean {
  const { assigneeId } = data;
  if (!assigneeId || assigneeId === by.id || assigneeId === createdBy) return false;
  return createdBy === by.id || actors.find(({ id }) => id === createdBy)?.ownerId === by.id;
}

/**
 * The task each one is a step of, by its id. One whose main task is in the trash stands on its own until that
 * comes back.
 */
export function mainTasksOf<T extends Task>(tasks: readonly T[]): Map<string, T> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const found = new Map<string, T>();
  for (const { id, data } of tasks) {
    const main = data.parentId && data.parentId !== id && byId.get(data.parentId);
    if (main) found.set(id, main);
  }
  return found;
}

/** Which tasks somebody wants to see. What is left out does not matter. */
export interface TaskFilter {
  /** `null` for tasks nobody is responsible for. */
  assigneeId?: string | null | undefined;
  projectId?: string | undefined;
  /** Due in this many days or earlier, so 0 is today and everything overdue. */
  dueWithin?: number | undefined;
}

export const isOverdue = ({ dueOn, status }: EntityDataByType["task"], today: string) =>
  dueOn !== null && dueOn < today && status !== "done";

/**
 * `today` is a day of the person looking. What they finished today stays in sight, but older work that
 * is done is no longer due.
 */
export function matchesTask(
  { data }: Task,
  filter: TaskFilter,
  today: string,
  /** Of a subtask, which is in the same project. */
  main?: Task,
): boolean {
  const { assigneeId, projectId, dueWithin } = filter;
  // A step that was left open when something that comes again was done. The next time has the same one.
  if (main?.data.rhythm && main.data.status === "done" && data.status !== "done") return false;
  if (assigneeId !== undefined && data.assigneeId !== assigneeId) return false;
  if (projectId !== undefined && (main ?? { data }).data.projectId !== projectId) return false;
  if (dueWithin === undefined) return true;
  if (data.dueOn === null || data.dueOn > addDays(today, dueWithin)) return false;
  return data.closedAt === null || Date.parse(data.closedAt) >= Date.parse(`${today}T00:00:00`);
}

/**
 * The tasks somebody wants to see, without the subtasks that are on the card or in the row of a main task that is
 * there as well. One that is still open is never hidden behind something that is done. With `keepsDated`, all
 * that have a day stay: it is the day that counts, for example under Today.
 */
export function tasksToShow<T extends Task>(
  tasks: readonly T[],
  filter: TaskFilter,
  today: string,
  keepsDated = false,
): T[] {
  const mains = mainTasksOf(tasks);
  const found = tasks.filter((task) => matchesTask(task, filter, today, mains.get(task.id)));
  const there = new Set(found.map(({ id }) => id));
  return found.filter(({ id, data }) => {
    const main = mains.get(id);
    if (!main || !there.has(main.id)) return true;
    if (keepsDated && data.dueOn !== null) return true;
    return main.data.status === "done" && data.status !== "done";
  });
}

/** The next step: what is due first, and of what is not due, what is first in the order people gave it. */
export function nextTaskOf<T extends Task>(tasks: readonly T[]): T | undefined {
  return tasks
    .filter(({ data }) => data.status !== "done")
    .toSorted(
      (a, b) =>
        (a.data.dueOn ?? "~").localeCompare(b.data.dueOn ?? "~") ||
        taskStatuses.indexOf(a.data.status) - taskStatuses.indexOf(b.data.status) ||
        comparePositions(a, b),
    )[0];
}

/** When something is to be done. That follows from its day, so there is no status for it. */
export const taskTimes = ["today", "soon", "later", "undated"] as const;
export type TaskTime = (typeof taskTimes)[number];

/** "today" is also what is overdue, and "soon" are the next seven days. */
export function timeOfTask({ dueOn }: Pick<EntityDataByType["task"], "dueOn">, today: string) {
  if (dueOn === null) return "undated";
  if (dueOn <= today) return "today";
  return dueOn <= addDays(today, 7) ? "soon" : "later";
}

/** What a new task needs to show up where it was added. */
export const taskFor = ({ assigneeId, projectId, dueWithin }: TaskFilter, today: string) => ({
  ...(assigneeId !== undefined && { assigneeId }),
  ...(projectId !== undefined && { projectId }),
  ...(dueWithin !== undefined && { dueOn: today }),
});

/**
 * By list, then in the order people gave it. What is done comes last, with the latest at the top. A task
 * that is due does not jump the queue: for that, there is `dueWithin`.
 */
export function compareTasks(a: Task, b: Task): number {
  const byStatus = taskStatuses.indexOf(a.data.status) - taskStatuses.indexOf(b.data.status);
  if (byStatus) return byStatus;
  if (a.data.status === "done") {
    return (b.data.closedAt ?? "").localeCompare(a.data.closedAt ?? "");
  }
  return comparePositions(a, b);
}

const DAYS = { every_day: 1, weekly: 7, biweekly: 14 } as const;
const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

/**
 * When something that comes again is due next: on the first of its days that is still ahead, so that nothing piles
 * up after a holiday. Without a day, it counts from today. The last day of a month stays the last one.
 */
export function nextDueOn(dueOn: string | null, rhythm: TaskRhythm, today: string): string {
  const from = dueOn ?? today;
  const isLast = addDays(from, 1).endsWith("-01");
  const dayAt = (count: number) => {
    if (rhythm in DAYS) return addDays(from, count * DAYS[rhythm as keyof typeof DAYS]);
    const months = count * MONTHS[rhythm as keyof typeof MONTHS];
    if (!isLast) return addMonths(from, months);
    return addDays(addMonths(`${from.slice(0, 7)}-01`, months + 1), -1);
  };
  let count = 1;
  if (from < today && rhythm in DAYS) {
    const passed = (Date.parse(today) - Date.parse(from)) / 86_400_000;
    count = Math.floor(passed / DAYS[rhythm as keyof typeof DAYS]) + 1;
  }
  while (dayAt(count) <= today) count++;
  return dayAt(count);
}
