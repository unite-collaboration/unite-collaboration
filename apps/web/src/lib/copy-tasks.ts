import {
  addDays,
  canAssignTo,
  comparePositions,
  type EntityDataByType,
  fragmentNameOf,
  mainTasksOf,
  positionAfter,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { applyUpdate, encodeStateAsUpdate, XmlElement, type XmlFragment } from "yjs";
import { rememberedActor } from "./session";

type Task = LocalEntity<"task">;

/** What is worth doing once more: not every time that something came again, only the last one. */
export function tasksToCopy(client: SyncClient, projectId: string): Task[] {
  const all = client.list("task");
  const mains = mainTasksOf(all);
  const repeated = new Set(all.map(({ data }) => data.previousId));
  return all
    .filter(({ id, data }) => data.projectId === projectId && !mains.has(id) && !repeated.has(id))
    .toSorted(comparePositions);
}

/** The first day on which one of them is due. */
export const firstDueOf = (tasks: readonly Task[]) =>
  tasks.flatMap(({ data }) => data.dueOn ?? []).toSorted()[0];

export const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000;

interface Target {
  /** If left out, they stay where they are, each right behind the one it was made from. */
  projectId?: string;
  /** By how many days they are moved, or nothing if they should have none. */
  days: number | undefined;
}

/** Makes tasks anew, with their subtasks and texts, and nothing done yet. Returns the ids of the new ones. */
export async function copyTasks(client: SyncClient, tasks: readonly Task[], target: Target) {
  const { projectId, days } = target;
  const texts: [string, string][] = [];
  const made: string[] = [];
  const copy = async (task: Task, where: Partial<Task["data"]>) => {
    const id = await client.create("task", { ...again(client, task.data, days), ...where });
    texts.push([task.id, id]);
    return id;
  };
  for (const task of tasks) {
    const all = client.list("task");
    const id = await copy(
      task,
      projectId
        ? {
            projectId,
            position: positionAfter(all, all.toSorted(comparePositions).at(-1)?.id ?? null),
          }
        : { position: positionAfter(all, task.id) },
    );
    made.push(id);
    const steps = all.filter(({ data }) => data.parentId === task.id).toSorted(comparePositions);
    for (const step of steps) {
      await copy(step, { parentId: id, projectId: null, position: step.data.position });
    }
  }
  // At the end, so that all of it can be taken back at once.
  for (const [from, to] of texts) await copyText(client, from, to);
  return made;
}

function again(client: SyncClient, data: EntityDataByType["task"], days: number | undefined) {
  const { previousId: _, closedAt: __, ...rest } = data;
  const me = rememberedActor();
  const before = client.actors.find(({ id }) => id === data.assigneeId);
  // An agent would start with all of them at once.
  const isFitting = before?.kind === "human" && !before.disabled && me && canAssignTo(before, me);
  const isNext = data.status === "done" || data.status === "waiting";
  return {
    ...rest,
    status: isNext ? ("next" as const) : data.status,
    assigneeId: isFitting ? before.id : data.assigneeId || isNext ? (me?.id ?? null) : null,
    waitingFor: "",
    dueOn: data.dueOn && days !== undefined ? addDays(data.dueOn, days) : null,
  };
}

async function copyText(client: SyncClient, from: string, to: string) {
  const [source, target] = await Promise.all([
    client.openBody("task", from),
    client.openBody("task", to),
  ]);
  applyUpdate(target.doc, encodeStateAsUpdate(source.doc));
  target.doc.transact(() => untick(target.doc.getXmlFragment(fragmentNameOf("notes"))));
  await target.flush();
  source.close();
  target.close();
}

function untick(inside: XmlFragment) {
  for (const each of inside.toArray()) {
    if (!(each instanceof XmlElement)) continue;
    if (each.nodeName === "checkListItem") each.setAttribute("checked", false as never);
    untick(each);
  }
}
