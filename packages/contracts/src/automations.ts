import {
  type AnyStatus,
  type AutomationOccasion,
  assetStatuses,
  companyKinds,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  goalStatuses,
  ideaStatuses,
  invoiceStatuses,
  meetingStatuses,
  opportunityStages,
  projectStatuses,
  proposalStatuses,
  taskStatuses,
} from "./entities.js";
import { isOver, type Moment } from "./meetings.js";
import { addDays } from "./money.js";

type Automation = EntityDataByType["automation"];
type Schedule = Pick<Automation, "weekdays" | "monthDay" | "time">;

/** The clock on the wall that a schedule means, wherever the server is. */
export const SCHEDULE_ZONE = "Europe/Vienna";
/** A meeting is prepared this long before it starts. */
export const PREPARE_MINUTES = 60;
/** How often automations of one person can start by themselves in a day, so that nothing uses up their Claude. */
export const MAX_STARTS_A_DAY = 50;
/** How many can follow each other when what Claude does in one sets off the next. */
export const MAX_CHAIN = 5;
/** Finished runs older than this are erased. What they have done stays. */
export const RUN_DAYS = 90;

const LONGEST_MONTH = 31;

export const canStartItself = (occasion: AutomationOccasion): boolean => occasion !== "click";

interface States {
  field: string;
  options: readonly AnyStatus[];
  /** What people wait for, and so what is set at first. */
  success: AnyStatus;
}

/** The field that says how far a record is, or what it is, and what can be in it. */
export const states: Partial<Record<EntityType, States>> = {
  task: { field: "status", options: taskStatuses, success: "done" },
  project: { field: "status", options: projectStatuses, success: "done" },
  meeting: { field: "status", options: meetingStatuses, success: "debriefed" },
  proposal: { field: "status", options: proposalStatuses, success: "accepted" },
  invoice: { field: "status", options: invoiceStatuses, success: "paid" },
  opportunity: { field: "stage", options: opportunityStages, success: "won" },
  company: { field: "kind", options: companyKinds, success: "customer" },
  goal: { field: "status", options: goalStatuses, success: "reached" },
  idea: { field: "status", options: ideaStatuses, success: "accepted" },
  asset: { field: "status", options: assetStatuses, success: "final" },
};
export const statusOf = (type: EntityType, data: EntityData): unknown => {
  const field = states[type]?.field;
  return field && (data as unknown as Record<string, unknown>)[field];
};

/** What an automation is for fits its occasion, so that none waits for something that can never happen. */
export function withSubject(given: Automation): Automation {
  const { occasion } = given;
  let { recordType, reaches, meetingType, startsItself } = given;
  if (occasion === "schedule") recordType = null;
  if (occasion === "before_meeting" || occasion === "after_meeting") recordType = "meeting";
  if (occasion === "on_create") recordType ??= "file";
  if (occasion === "on_status" && !(recordType && states[recordType])) recordType = "task";
  const known = occasion === "on_status" && recordType ? states[recordType] : undefined;
  if (!reaches || !known?.options.includes(reaches)) reaches = known?.success ?? null;
  if (recordType !== "meeting") meetingType = null;
  if (!canStartItself(occasion)) startsItself = false;
  return { ...given, recordType, reaches, meetingType, startsItself };
}

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: SCHEDULE_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** What the clock says at a moment, as if it was UTC. */
function wallAt(time: number) {
  const parts = new Map(clock.formatToParts(time).map(({ type, value }) => [type, value]));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}Z`;
}

/** When a clock says this. A time that is skipped in spring is an hour later. */
function momentOf(day: string, time: string): number {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  const offsetAt = (moment: number) =>
    Date.parse(wallAt(moment)) - Math.floor(moment / 1_000) * 1_000;
  const guess = wanted - offsetAt(wanted);
  const better = wanted - offsetAt(guess);
  return Date.parse(wallAt(better)) === wanted ? better : Math.max(guess, better);
}

/** 1 is Monday, 7 is Sunday. */
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/** In a month that is too short, the last day counts. */
function isOn({ weekdays, monthDay }: Schedule, day: string) {
  if (monthDay === null) return weekdays.includes(weekdayOf(day));
  const date = Number(day.slice(8));
  return date === monthDay || (date < monthDay && addDays(day, 1).endsWith("-01"));
}

function findStart(schedule: Schedule, now: number, step: 1 | -1): Date | undefined {
  const today = wallAt(now).slice(0, 10);
  for (let count = 0; count <= LONGEST_MONTH; count++) {
    const day = addDays(today, count * step);
    if (!isOn(schedule, day)) continue;
    const moment = momentOf(day, schedule.time);
    if (step === 1 ? moment > now : moment <= now) return new Date(moment);
  }
  return undefined;
}

/** The next time a schedule is due. Undefined if no day was chosen. */
export const nextStartOf = (schedule: Schedule, now: Date) => findStart(schedule, now.getTime(), 1);
/** The last time it was due, which may be right now. */
export const lastStartOf = (schedule: Schedule, now: Date) =>
  findStart(schedule, now.getTime(), -1);

/** Whether an automation about meetings is for one like this. */
export const fitsMeeting = (
  { meetingType }: Pick<Automation, "meetingType">,
  meeting: Pick<EntityDataByType["meeting"], "type">,
) => meetingType === null || meetingType === meeting.type;

interface Owned {
  createdBy: string;
  createdAt: string;
  data: Automation;
}

interface Thing {
  type: EntityType;
  data: EntityData;
}

/** Whether an automation is for something like this. */
export const isFor = (automation: Automation, { type, data }: Thing) =>
  automation.recordType === type &&
  (type !== "meeting" || fitsMeeting(automation, data as EntityDataByType["meeting"]));

/**
 * What prepares a meeting is over with it, and nothing can come of one that is certainly still ahead. Otherwise people decide:
 * a meeting may have no date, and something can be done once more.
 */
function isTimely({ occasion }: Automation, { data }: Thing, moment: Moment) {
  if (occasion !== "before_meeting" && occasion !== "after_meeting") return true;
  const meeting = data as EntityDataByType["meeting"];
  if (occasion === "before_meeting")
    return !isOver(meeting, moment) && meeting.status !== "debriefed";
  const { startsAt, on } = meeting;
  return startsAt ? Date.parse(startsAt) <= moment.time : on === null || on <= moment.today;
}

/**
 * Which automations to offer at a record, one's own first, and then the oldest. Those of others are left out where one's own
 * does the same: it has the same name, or is for the same moment of a meeting.
 */
export function automationsFor<T extends Owned>(
  automations: readonly T[],
  thing: Thing,
  moment: Moment,
  isOwn: (automation: T) => boolean,
): T[] {
  const fitting = automations
    .filter(({ data }) => isFor(data, thing) && isTimely(data, thing, moment))
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  const isTimed = ({ data }: T) => data.occasion.endsWith("_meeting");
  const nameOf = ({ data }: T) => data.title.trim().toLowerCase();
  const own = fitting.filter(isOwn);
  const names = new Set(own.map(nameOf));
  const others = fitting.filter((each) => {
    if (isOwn(each) || names.has(nameOf(each)) || (isTimed(each) && own.some(isTimed)))
      return false;
    names.add(nameOf(each));
    return true;
  });
  return [...own, ...others];
}
