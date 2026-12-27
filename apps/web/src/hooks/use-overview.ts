import { compareTasks, isOverdue, matchesTask, tasksToShow } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { startOfMeeting } from "@/lib/meetings";
import { rememberedActor } from "@/lib/session";
import { useChange } from "./use-change";
import { useClient, useList } from "./use-sync";
import { useTasks } from "./use-tasks";
import { dayOf, useToday } from "./use-today";

/** What is left for this person today: what is late, and what is due or takes place today. Nothing else. */
export function useOverview() {
  const client = useClient();
  const today = useToday();
  const me = rememberedActor()?.id ?? null;
  const { tasks } = useTasks({ assigneeId: me }, { keepsDated: true });
  const all = useList("task");
  const meetings = useList("meeting");
  const change = useChange();

  const groups = useMemo(() => {
    const isDue = (task: LocalEntity<"task">) => matchesTask(task, { dueWithin: 0 }, today);
    const byDay = (a: LocalEntity<"task">, b: LocalEntity<"task">) =>
      (a.data.dueOn ?? "").localeCompare(b.data.dueOn ?? "");
    const open = tasks.filter((task) => isDue(task) && task.data.status !== "done");
    return {
      overdue: open.filter(({ data }) => isOverdue(data, today)).sort(byDay),
      due: open.filter(({ data }) => !isOverdue(data, today)),
      /** Whatever they finished today, also what was not due. */
      finished: tasks.filter(({ data }) => data.closedAt && dayOf(data.closedAt) === today).length,
    };
  }, [tasks, today]);

  /** Would otherwise be under nobody's day, and only be found by chance. */
  const unclaimed = useMemo(
    () =>
      tasksToShow(all, { assigneeId: null, dueWithin: 0 }, today, true)
        .filter(({ data }) => data.status !== "done")
        .toSorted(
          (a, b) => (a.data.dueOn ?? "").localeCompare(b.data.dueOn ?? "") || compareTasks(a, b),
        ),
    [all, today],
  );

  const upcoming = useMemo(() => {
    const now = new Date().toISOString();
    const dayBegan = new Date(`${today}T00:00:00`).toISOString();
    return meetings
      .filter(({ data }) => {
        const start = startOfMeeting(data);
        if (!start || dayOf(start) > today) return false;
        // Without a time, it may still be to come until the day is over.
        return data.startsAt ? (data.endsAt ?? data.startsAt) >= now : start >= dayBegan;
      })
      .toSorted((a, b) =>
        (startOfMeeting(a.data) ?? "").localeCompare(startOfMeeting(b.data) ?? ""),
      );
  }, [meetings, today]);

  return {
    today,
    ...groups,
    unclaimed,
    meetings: upcoming,
    finish: (id: string, done: boolean) =>
      void client.update("task", id, { status: done ? "done" : "next" }),
    /** Whoever takes a task means to do it. */
    take: (id: string) => void change({ id, type: "task" }, { assigneeId: me, status: "next" }),
  };
}
