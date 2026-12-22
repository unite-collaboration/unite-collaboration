import { type Entity, type EntityDataByType, taskStatuses } from "./entities.js";
import { addDays } from "./money.js";

type Task = Pick<Entity<"task">, "data" | "createdAt">;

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
export function matchesTask({ data }: Task, filter: TaskFilter, today: string): boolean {
  const { assigneeId, projectId, dueWithin } = filter;
  if (assigneeId !== undefined && data.assigneeId !== assigneeId) return false;
  if (projectId !== undefined && data.projectId !== projectId) return false;
  if (dueWithin === undefined) return true;
  if (data.dueOn === null || data.dueOn > addDays(today, dueWithin)) return false;
  return data.closedAt === null || Date.parse(data.closedAt) >= Date.parse(`${today}T00:00:00`);
}

/** What a new task needs to show up where it was added. */
export const taskFor = ({ assigneeId, projectId, dueWithin }: TaskFilter, today: string) => ({
  ...(assigneeId !== undefined && { assigneeId }),
  ...(projectId !== undefined && { projectId }),
  ...(dueWithin !== undefined && { dueOn: today }),
});

/** By list, then what is due first. What is done comes last, with the latest at the top. */
export function compareTasks(a: Task, b: Task): number {
  const byStatus = taskStatuses.indexOf(a.data.status) - taskStatuses.indexOf(b.data.status);
  if (byStatus) return byStatus;
  if (a.data.status === "done") {
    return (b.data.closedAt ?? "").localeCompare(a.data.closedAt ?? "");
  }
  const byDay = (a.data.dueOn ?? "9999").localeCompare(b.data.dueOn ?? "9999");
  return byDay || a.createdAt.localeCompare(b.createdAt);
}
