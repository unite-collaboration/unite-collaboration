import type { Dates } from "@unite/contracts";
import { Rejection } from "./rejection.js";

const DAY_MS = 86_400_000;

export interface Moments {
  createdAt: Date;
  updatedAt: Date;
}

/** The dates of a new entity. If only one is known, nothing is known to have happened after it. */
export function datesOfNew(given: Dates | undefined, now: Date): Moments {
  const createdAt = read(given?.createdAt, now);
  const updatedAt = read(given?.updatedAt, now);
  return inOrder({
    createdAt: createdAt ?? updatedAt ?? now,
    updatedAt: updatedAt ?? createdAt ?? now,
  });
}

/** The dates after a change. Correcting only the dates is not a change to what the entity says. */
export function datesAfter(
  current: Moments,
  given: Dates | undefined,
  now: Date,
  isChanged: boolean,
): Moments {
  const createdAt = read(given?.createdAt, now) ?? current.createdAt;
  const updatedAt = read(given?.updatedAt, now);
  if (updatedAt) return inOrder({ createdAt, updatedAt });
  const last = isChanged ? now : current.updatedAt;
  return { createdAt, updatedAt: new Date(Math.max(+last, +createdAt)) };
}

function read(value: string | undefined, now: Date) {
  if (value === undefined) return undefined;
  const date = new Date(value);
  if (date <= now) return date;
  // Where it is already tomorrow, or on a clock that is fast.
  if (date.getTime() - now.getTime() <= DAY_MS) return now;
  throw new Rejection("createdAt and updatedAt cannot be in the future");
}

function inOrder(dates: Moments) {
  if (dates.updatedAt >= dates.createdAt) return dates;
  throw new Rejection("updatedAt cannot be before createdAt. To set an earlier one, set both");
}
