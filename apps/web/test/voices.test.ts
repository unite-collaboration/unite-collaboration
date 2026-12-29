import { expect, it } from "vitest";
import { strengthOf } from "../src/lib/voices";

it("Knows a voice better from several meetings than from a long one", () => {
  expect(strengthOf({})).toBe(0);
  expect(strengthOf({ seconds: 3_600, meetings: 1 })).toBeLessThan(0.8);
  expect(strengthOf({ seconds: 60, meetings: 3 })).toBe(1);
});
