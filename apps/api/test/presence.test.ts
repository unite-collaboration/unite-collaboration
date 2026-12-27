import type { Actor } from "@unite/contracts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Database } from "../src/database/database.js";
import { PresenceService } from "../src/live/presence.service.js";

/** Every record is there, and everybody can see it. */
const db = {
  select: () => ({ from: () => ({ where: async () => [{ audience: null }] }) }),
} as unknown as Database;

const agent: Actor = {
  id: "00000000-0000-4000-8000-000000000001",
  kind: "agent",
  name: "Claude",
  ownerId: "00000000-0000-4000-8000-000000000002",
  disabled: false,
  photo: null,
};
const entityId = "00000000-0000-4000-8000-000000000003";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("shows an agent only where it works, and not for longer than that", async () => {
  const presence = new PresenceService(db);
  const focus = () => presence.list(agent).map((each) => each.focus?.entityId ?? null);
  presence.touchAgent(agent);
  expect(focus()).toEqual([null]);

  presence.touchAgent(agent, { entityId, field: null, activity: "editing" });
  await vi.advanceTimersByTimeAsync(10);
  expect(focus()).toEqual([entityId]);

  // It goes on with something that is about no record.
  await vi.advanceTimersByTimeAsync(40_000);
  presence.touchAgent(agent);
  expect(focus()).toEqual([entityId]);
  await vi.advanceTimersByTimeAsync(21_000);
  expect(focus()).toEqual([null]);

  await vi.advanceTimersByTimeAsync(120_000);
  expect(focus()).toEqual([]);
  presence.onApplicationShutdown();
});

it("lets an agent stay long enough for people to see it", async () => {
  const presence = new PresenceService(db);
  const [first, second, third] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-0000000000${n}0`);
  const visit = (id = "") =>
    presence.touchAgent(agent, { entityId: id, field: null, activity: "viewing" });
  const at = () => presence.list(agent)[0]?.focus?.entityId;
  visit(first);
  await vi.advanceTimersByTimeAsync(100);
  visit(second);
  await vi.advanceTimersByTimeAsync(100);
  visit(third);
  await vi.advanceTimersByTimeAsync(700);
  expect(at()).toBe(first);
  // What it was at in between is left out.
  await vi.advanceTimersByTimeAsync(200);
  expect(at()).toBe(third);
  // Whoever has been there long enough can go at once.
  await vi.advanceTimersByTimeAsync(2_000);
  visit(first);
  await vi.advanceTimersByTimeAsync(10);
  expect(at()).toBe(first);
  presence.onApplicationShutdown();
});
