import { addDays } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { rememberedActor } from "@/lib/session";
import { countDone, tasksInside } from "@/lib/subtasks";
import { useClient, useList } from "./use-sync";
import { useToday } from "./use-today";

type Goal = LocalEntity<"goal">;

/** Until somebody looks at a goal again. */
const REVIEW_DAYS = 28;

const isOpen = ({ data }: Goal) => data.status === "draft" || data.status === "active";

/** Whether the day has come on which somebody wanted to look at a goal again. */
export const isToReview = (goal: Goal, today: string) =>
  isOpen(goal) && goal.data.reviewOn !== null && goal.data.reviewOn <= today;

/** The goals this person should look at again. One without a person is for everybody. */
export function useGoalsToReview(): Goal[] {
  const today = useToday();
  const me = rememberedActor()?.id;
  return useList("goal").filter(
    (goal) => isToReview(goal, today) && (!goal.data.ownerId || goal.data.ownerId === me),
  );
}

/** Where a goal stands, as far as that follows from what contributes to it. */
export function useGoal(goal: Goal) {
  const client = useClient();
  const today = useToday();
  useList("task");
  const projects = useList("project").filter(({ data }) => data.goalId === goal.id);
  const tasks = projects.flatMap(({ id }) => tasksInside(client, id));
  const { targetOn } = goal.data;
  return {
    projects,
    ideas: useList("idea").filter(({ data }) => data.goalId === goal.id),
    tasks,
    done: countDone(tasks),
    isToReview: isToReview(goal, today),
    /** Below zero once the day is over. Nothing if it does not matter any more. */
    daysLeft:
      targetOn && isOpen(goal)
        ? Math.round((Date.parse(targetOn) - Date.parse(today)) / 86_400_000)
        : undefined,
    nextReview: addDays(today, REVIEW_DAYS),
    review: () => void client.update("goal", goal.id, { reviewOn: addDays(today, REVIEW_DAYS) }),
  };
}
