import { comparePositions, mainTasksOf } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { rememberLast } from "./remember";

type Task = LocalEntity<"task">;

/** What is inside of each task and each project. A project counts its main tasks, not their steps. */
const groupByWhole = rememberLast((tasks: readonly Task[]) => {
  const mains = mainTasksOf(tasks);
  const found = new Map<string, Task[]>();
  for (const task of tasks) {
    const whole = mains.get(task.id)?.id ?? task.data.projectId;
    if (!whole) continue;
    const inside = found.get(whole);
    if (inside) inside.push(task);
    else found.set(whole, [task]);
  }
  for (const inside of found.values()) inside.sort(comparePositions);
  return found;
});

/** The subtasks of a task, or the tasks of a project, in the order people gave them. */
export const tasksInside = (client: SyncClient, id: string): readonly Task[] =>
  groupByWhole(client.list("task")).get(id) ?? [];

export const countDone = (tasks: readonly Task[]) =>
  tasks.filter(({ data }) => data.status === "done").length;
