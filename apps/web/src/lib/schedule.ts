import { canStartItself, type EntityDataByType, SCHEDULE_ZONE } from "@unite/contracts";
import { locale, t } from "./i18n";
import { typeNames } from "./links";
import { nameOfOption } from "./option-names";

type Automation = EntityDataByType["automation"];

/** What is for a record is started there. A file can be added on the spot, and for a meeting the agent takes the next one. */
export const canStartAlone = ({ recordType }: Automation) =>
  recordType === null || recordType === "file" || recordType === "meeting";

/** The one for files that nobody has said a place for. */
export const isForNewFiles = ({ occasion, recordType, startsItself }: Automation) =>
  occasion === "on_create" && recordType === "file" && startsItself;

/** 1 is Monday, 7 is Sunday. */
export const weekdays = [1, 2, 3, 4, 5, 6, 7] as const;
/** 2024 began with a Monday. */
export const nameOfWeekday = (day: number, weekday: "short" | "long" = "short") =>
  new Date(2024, 0, day).toLocaleDateString(locale, { weekday });

const isWorkweek = (days: readonly number[]) => days.join() === "1,2,3,4,5";

/** "Weekdays", "Every day", or each of them. */
export function namesOfWeekdays(days: readonly number[]): string {
  if (days.length === 7) return t("Every day");
  if (isWorkweek(days)) return t("Weekdays");
  if (days.length === 1) return t("Every {day}", { day: nameOfWeekday(days[0] ?? 1, "long") });
  return days.map((day) => nameOfWeekday(day)).join(", ") || t("Never");
}

export const LAST_DAY = 31;
export const nameOfMonthDay = (day: number) =>
  day === LAST_DAY ? t("On the last day of a month") : t("Monthly on day {day}", { day });

/** Only worth a word for whoever is somewhere else. */
export const isElsewhere = () =>
  new Intl.DateTimeFormat("en", { timeZoneName: "longOffset" }).format() !==
  new Intl.DateTimeFormat("en", { timeZoneName: "longOffset", timeZone: SCHEDULE_ZONE }).format();

/** What starts an automation, in a few words, and whether it does so right now. */
export function describeOccasion(automation: Automation): string {
  const trigger = describeTrigger(automation);
  const isPaused = canStartItself(automation.occasion) && !automation.startsItself;
  return isPaused ? `${trigger} · ${t("paused")}` : trigger;
}

function describeTrigger(automation: Automation): string {
  const { occasion, monthDay, time, meetingType, recordType, reaches } = automation;
  // Without a sentence around it, no language needs a gender for it.
  const type = recordType && typeNames[recordType];
  const kind = [type, meetingType && nameOfOption(meetingType)].filter(Boolean).join(" ");
  switch (occasion) {
    case "schedule": {
      const days =
        monthDay === null ? namesOfWeekdays(automation.weekdays) : nameOfMonthDay(monthDay);
      return t("{days} at {time}", { days, time });
    }
    case "before_meeting":
      return `${kind} · ${t("1 hour before")}`;
    case "after_meeting":
      return `${kind} · ${t("after transcript")}`;
    case "on_create":
      return `${kind} · ${t("created")}`;
    case "on_status":
      return `${kind} · ${t("status")}: ${nameOfOption(reaches ?? "")}`;
    case "click":
      return kind ? `${kind} · ${t("manual")}` : t("Manual");
  }
}
