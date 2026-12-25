import { type Actor, canAssignTo } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { rememberedActor } from "@/lib/session";
import { tasksInside } from "@/lib/subtasks";
import { useChange } from "./use-change";
import { useClient, useList } from "./use-sync";

/** The steps of a task, and what can be done with them. */
export function useSubtasks({ id, data }: LocalEntity<"task">) {
  const client = useClient();
  const change = useChange();
  const all = useList("task");
  const tasks = tasksInside(client, id);

  /** Whoever does the task does its steps. An agent would be called for each of them, so not an agent. */
  function assigneeOfNew() {
    const me = rememberedActor();
    const isFitting = (actor: Actor) =>
      actor.kind === "human" && !actor.disabled && !!me && canAssignTo(actor, me);
    const same = client.actors.find((actor) => actor.id === data.assigneeId && isFitting(actor));
    return same?.id ?? me?.id ?? null;
  }

  return {
    tasks,
    add: (title: string) => {
      const assigneeId = assigneeOfNew();
      const status = assigneeId ? "next" : "inbox";
      return client.create("task", { title, status, parentId: id, assigneeId });
    },
    finish: (taskId: string, done: boolean) =>
      void change({ id: taskId, type: "task" }, { status: done ? "done" : "next" }),
    /** Right after another one, or to the top. */
    place: (taskId: string, afterId: string | null) => client.move("task", taskId, afterId, all),
  };
}
