import { addDays, isOverdue, matchesTask } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { rememberedActor } from "@/lib/session";
import { useClient, useList } from "./use-sync";
import { useTasks } from "./use-tasks";
import { useToday } from "./use-today";

const MEETING_DAYS = 7;

/** What this person should know at the start of the day. */
export function useOverview() {
  const client = useClient();
  const today = useToday();
  const me = rememberedActor()?.id ?? null;
  const { tasks } = useTasks({ assigneeId: me });
  const meetings = useList("meeting");

  const groups = useMemo(() => {
    const isDue = (task: LocalEntity<"task">) => matchesTask(task, { dueWithin: 0 }, today);
    const byDay = (a: LocalEntity<"task">, b: LocalEntity<"task">) =>
      (a.data.dueOn ?? "").localeCompare(b.data.dueOn ?? "");
    return {
      overdue: tasks.filter(({ data }) => isOverdue(data, today)).sort(byDay),
      due: tasks.filter((task) => isDue(task) && !isOverdue(task.data, today)),
      next: tasks.filter((task) => task.data.status === "next" && !isDue(task)),
    };
  }, [tasks, today]);

  const upcoming = useMemo(() => {
    const now = new Date().toISOString();
    const end = addDays(today, MEETING_DAYS);
    return meetings
      .filter(({ data }) => {
        const over = data.endsAt ?? data.startsAt;
        return data.startsAt && over && data.startsAt.slice(0, 10) <= end && over >= now;
      })
      .toSorted((a, b) => (a.data.startsAt ?? "").localeCompare(b.data.startsAt ?? ""));
  }, [meetings, today]);

  return {
    today,
    ...groups,
    meetings: upcoming,
    finish: (id: string, done: boolean) =>
      void client.update("task", id, { status: done ? "done" : "next" }),
  };
}
