import type { EntityDataByType } from "./entities.js";

type Times = Pick<EntityDataByType["meeting"], "startsAt" | "on">;

/** The moment somebody is looking, and what day it is for them. */
export interface Moment {
  /** In milliseconds. */
  time: number;
  today: string;
}

/** How long most meetings take. Nobody has to say when one ends. */
const USUAL_MS = 3_600_000;

/** Whether people are in it or have been. With only a day, nobody can tell before that day is over. */
export const hasBegun = ({ startsAt, on }: Times, { time, today }: Moment): boolean =>
  startsAt ? Date.parse(startsAt) <= time : on !== null && on < today;

export function isOver(meeting: Times, moment: Moment): boolean {
  const { startsAt } = meeting;
  if (!startsAt) return hasBegun(meeting, moment);
  return Date.parse(startsAt) + USUAL_MS <= moment.time;
}

/**
 * How far a meeting is. That it took place follows from the clock, so nobody has to say it: until somebody has
 * written down what came of it, it is `held`.
 */
export const stepOfMeeting = (
  meeting: Times & Pick<EntityDataByType["meeting"], "status">,
  moment: Moment,
) => (meeting.status !== "debriefed" && isOver(meeting, moment) ? "held" : meeting.status);
