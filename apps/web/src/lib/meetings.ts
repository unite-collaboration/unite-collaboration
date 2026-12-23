import type { EntityDataByType, TextPartName } from "@unite/contracts";
import { dayOf } from "@/hooks/use-today";
import { t } from "./i18n";

type Meeting = EntityDataByType["meeting"];

/** When a meeting is, to compare and sort. With only a day, it is the beginning of that day. */
export const startOfMeeting = ({ startsAt, on }: Meeting): string | null =>
  startsAt ?? (on ? new Date(`${on}T00:00:00`).toISOString() : null);

/** The day it was or will be on. */
export const dayOfMeeting = ({ startsAt, on }: Meeting): string | null =>
  startsAt ? dayOf(startsAt) : on;

/** What there is to look at in a meeting. Only one at a time, so that a long recording is in nobody's way. */
export const meetingParts = ["preparation", "notes", "result", "transcript"] as const;
export type MeetingPart = (typeof meetingParts)[number];

export const partNames: Record<MeetingPart, string> = {
  preparation: t("Preparation"),
  notes: t("Notes"),
  result: t("Result"),
  transcript: t("Transcript"),
};

/** Before a meeting, people look at what it will be about, and afterwards at what came out of it. */
export const partFor = ({ status }: Meeting): TextPartName =>
  status === "debriefed" ? "result" : "preparation";
