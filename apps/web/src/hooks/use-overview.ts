import { addDays, isOverdue, matchesTask, timeOfTask } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { startOfMeeting } from "@/lib/meetings";
import { rememberedActor } from "@/lib/session";
import { useClient, useList } from "./use-sync";
import { useTasks } from "./use-tasks";
import { dayOf, useToday } from "./use-today";

const MEETING_DAYS = 7;

/** What this person should know at the start of the day. */
export function useOverview() {
  const client = useClient();
  const today = useToday();
  const me = rememberedActor()?.id ?? null;
  const { tasks } = useTasks({ assigneeId: me }, true);
  const meetings = useList("meeting");

  const groups = useMemo(() => {
    const isDue = (task: LocalEntity<"task">) => matchesTask(task, { dueWithin: 0 }, today);
    const byDay = (a: LocalEntity<"task">, b: LocalEntity<"task">) =>
      (a.data.dueOn ?? "").localeCompare(b.data.dueOn ?? "");
    return {
      overdue: tasks.filter(({ data }) => isOverdue(data, today)).sort(byDay),
      due: tasks.filter((task) => isDue(task) && !isOverdue(task.data, today)),
      soon: tasks
        .filter(({ data }) => data.status !== "done" && timeOfTask(data, today) === "soon")
        .sort(byDay),
      next: tasks.filter(({ data }) => data.status === "next" && data.dueOn === null),
    };
  }, [tasks, today]);

  const upcoming = useMemo(() => {
    const now = new Date().toISOString();
    const dayBegan = new Date(`${today}T00:00:00`).toISOString();
    const end = addDays(today, MEETING_DAYS);
    return meetings
      .filter(({ data }) => {
        const start = startOfMeeting(data);
        if (!start || dayOf(start) > end) return false;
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
    meetings: upcoming,
    finish: (id: string, done: boolean) =>
      void client.update("task", id, { status: done ? "done" : "next" }),
  };
}
