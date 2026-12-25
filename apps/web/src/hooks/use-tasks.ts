import {
  canAssignTo,
  compareTasks,
  isGivenBy,
  mainTasksOf,
  matchesTask,
  positionAfter,
  type TaskFilter,
  type TaskStatus,
  taskFor,
  tasksToShow,
} from "@unite/contracts";
import { useMemo } from "react";
import { navigate, useAddress } from "@/lib/route";
import { rememberedActor } from "@/lib/session";
import { useChange } from "./use-change";
import { useClient, useList } from "./use-sync";
import { useToday } from "./use-today";

/**
 * The tasks somebody wants to see, in order, and how to add one that belongs there. A subtask is not listed
 * next to its main task, except with `keepsDated`, if it has a day.
 */
export function useTasks({ assigneeId, projectId, dueWithin }: TaskFilter, keepsDated = false) {
  const client = useClient();
  const change = useChange();
  const all = useList("task");
  const today = useToday();
  const filter = useMemo(
    () => ({ assigneeId, projectId, dueWithin }),
    [assigneeId, projectId, dueWithin],
  );
  const tasks = useMemo(
    () => tasksToShow(all, filter, today, keepsDated).sort(compareTasks),
    [all, filter, today, keepsDated],
  );
  return {
    tasks,
    /** Of all that fit, those this person gave to others: also a single step of a task they do themselves. */
    given: () => {
      const me = rememberedActor();
      if (!me) return [];
      const mains = mainTasksOf(all);
      return all
        .filter((task) => matchesTask(task, filter, today, mains.get(task.id)))
        .filter((task) => isGivenBy(task, me, client.actors));
    },
    /** Puts a task on a list, right after another one or at the top. */
    place: async (id: string, status: TaskStatus, afterId: string | null) => {
      const siblings = all.filter((task) => task.id !== id && task.data.status === status);
      const position = positionAfter(siblings, afterId);
      await change({ id, type: "task" }, { status, position });
    },
    add: (title: string, status: TaskStatus = "inbox") => {
      const data = taskFor(filter, today);
      const me = rememberedActor();
      const assignee = client.actors.find(({ id }) => id === data.assigneeId);
      // While looking at the tasks of somebody else's Claude: a new one cannot go there.
      if (assignee && me && !canAssignTo(assignee, me)) delete data.assigneeId;
      // Whoever writes it on such a list means to do it, unless they say otherwise.
      if (status !== "inbox" && me) data.assigneeId ??= me.id;
      return client.create("task", { title, status, ...data });
    },
  };
}

/** What the filters can be set to. A person can also be chosen by id. */
export interface TaskView {
  view: "board" | "days" | "table" | "given";
  who: string;
  when: "" | "today" | "week";
  project: string;
  /** Only for the table. A board shows them all. */
  status: string;
}

const days = { "": undefined, today: 0, week: 7 };

/** The filters are in the address, so that they can be kept as a bookmark or sent to others. */
export function useTaskView() {
  const { query } = useAddress();
  const params = new URLSearchParams(query);
  const when = params.get("when");
  const view = params.get("view");
  const current: TaskView = {
    view: view === "table" || view === "days" || view === "given" ? view : "board",
    who: params.get("who") ?? "",
    when: when === "today" || when === "week" ? when : "",
    project: params.get("project") ?? "",
    status: (params.get("view") === "table" && params.get("status")) || "",
  };
  const people: Record<string, string | null | undefined> = {
    "": undefined,
    me: rememberedActor()?.id,
    nobody: null,
  };
  const filter: TaskFilter = {
    assigneeId: current.who in people ? people[current.who] : current.who,
    projectId: current.project || undefined,
    dueWithin: days[current.when],
  };
  return {
    current,
    filter,
    /** Belongs at the end of every link that should keep the filters. */
    search: searchOf(current),
    change: (changes: Partial<TaskView>) => {
      navigate(`/tasks${searchOf({ ...current, ...changes })}`, { replace: true });
    },
  };
}

export function searchOf({ view, status, ...filters }: Partial<TaskView>) {
  const params = new URLSearchParams();
  if (view && view !== "board") params.set("view", view);
  if (view === "table" && status) params.set("status", status);
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  return params.size ? `?${params}` : "";
}
