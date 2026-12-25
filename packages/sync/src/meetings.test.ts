import { hasBegun, isOver, stepOfMeeting } from "@unite/contracts";
import { expect, it } from "vitest";

const now = { time: Date.parse("2026-03-10T09:00:00Z"), today: "2026-03-10" };
const at = (startsAt: string | null, endsAt: string | null = null, on: string | null = null) => ({
  startsAt,
  endsAt,
  on,
});

it("does not take a meeting this afternoon for one that took place", () => {
  expect(hasBegun(at("2026-03-10T14:00:00Z"), now)).toBe(false);
  expect(hasBegun(at("2026-03-10T08:30:00Z"), now)).toBe(true);
});

it("is over at its end, or an hour later if nobody said when that is", () => {
  expect(isOver(at("2026-03-10T08:30:00Z"), now)).toBe(false);
  expect(isOver(at("2026-03-10T08:00:00Z"), now)).toBe(true);
  expect(isOver(at("2026-03-10T07:00:00Z", "2026-03-10T10:00:00Z"), now)).toBe(false);
});

it("waits for the end of the day if only the day is known", () => {
  expect(isOver(at(null, null, "2026-03-10"), now)).toBe(false);
  expect(isOver(at(null, null, "2026-03-09"), now)).toBe(true);
  expect(isOver(at(null), now)).toBe(false);
});

it("is held until somebody has written down what came of it", () => {
  const past = at("2026-03-09T08:00:00Z");
  expect(stepOfMeeting({ ...past, status: "created" }, now)).toBe("held");
  expect(stepOfMeeting({ ...past, status: "debriefed" }, now)).toBe("debriefed");
  expect(stepOfMeeting({ ...at("2026-03-11T08:00:00Z"), status: "prepared" }, now)).toBe(
    "prepared",
  );
});
