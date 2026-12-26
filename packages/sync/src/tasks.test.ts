import {
  compareTasks,
  type EntityDataByType,
  isGivenBy,
  isOverdue,
  matchesTask,
  nextDueOn,
  type TaskFilter,
  taskFor,
  tasksToShow,
} from "@unite/contracts";
import { expect, it } from "vitest";

const today = "2026-03-10";
const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();
let count = 0;
const task = (title: string, data: Partial<EntityDataByType["task"]> = {}, day?: string) => ({
  id: title,
  data: {
    title,
    status: "next" as const,
    parentId: null,
    projectId: null,
    aboutId: null,
    waitingFor: "",
    rhythm: null,
    previousId: null,
    assigneeId: null,
    dueOn: null,
    closedAt: day ? at(day) : null,
    position: `a${count++}`,
    ...data,
  },
});
const tasks = [
  task("no date"),
  task("late", { dueOn: "2026-03-01", assigneeId: "anna" }),
  task("today", { dueOn: today, projectId: "house" }),
  task("soon", { dueOn: "2026-03-17", assigneeId: "anna" }),
  task("later", { dueOn: "2026-03-18" }),
  task("done long ago", { dueOn: "2026-03-01", status: "done" }, "2026-03-09"),
  task("done today", { dueOn: "2026-03-01", status: "done" }, today),
];
const found = (filter: TaskFilter) =>
  tasks.filter((each) => matchesTask(each, filter, today)).map(({ data }) => data.title);

it("finds tasks by person, project and day", () => {
  expect(found({})).toHaveLength(tasks.length);
  expect(found({ dueWithin: 0 })).toEqual(["late", "today", "done today"]);
  expect(found({ dueWithin: 7 })).toEqual(["late", "today", "soon", "done today"]);
  expect(found({ assigneeId: "anna", dueWithin: 0 })).toEqual(["late"]);
  expect(found({ assigneeId: null, projectId: "house" })).toEqual(["today"]);
});

it("lists a subtask only where its main task is not listed", () => {
  const all = [
    task("main", { projectId: "house", assigneeId: "anna" }),
    task("step", { parentId: "main", assigneeId: "anna" }),
    task("step of Ben", { parentId: "main", assigneeId: "ben" }),
    task("step today", { parentId: "main", assigneeId: "anna", dueOn: today }),
    task("finished", { projectId: "house", status: "done" }, today),
    task("left open", { parentId: "finished" }),
    task("done with it", { parentId: "finished", status: "done" }, today),
    task("alone", { parentId: "in the trash" }),
  ];
  const shown = (filter: TaskFilter, keepsDated?: boolean) =>
    tasksToShow(all, filter, today, keepsDated).map(({ id }) => id);
  expect(shown({})).toEqual(["main", "finished", "left open", "alone"]);
  expect(shown({ assigneeId: "anna" })).toEqual(["main"]);
  expect(shown({ assigneeId: "anna" }, true)).toEqual(["main", "step today"]);
  // The main task is not on this list, so the step is, also in the project it follows from.
  expect(shown({ assigneeId: "ben", projectId: "house" })).toEqual(["step of Ben"]);
  expect(shown({ dueWithin: 0, projectId: "house" })).toEqual(["step today"]);
});

it("shows a new task where it was added", () => {
  for (const filter of [{}, { assigneeId: "anna", projectId: "house", dueWithin: 7 }]) {
    expect(matchesTask(task("new", taskFor(filter, today)), filter, today)).toBe(true);
  }
});

it("keeps the order people chose, and puts what is done last", () => {
  expect(tasks.toSorted(compareTasks).map(({ data }) => data.title)).toEqual([
    "no date",
    "late",
    "today",
    "soon",
    "later",
    "done today",
    "done long ago",
  ]);
  expect(tasks.filter(({ data }) => isOverdue(data, today))).toHaveLength(1);
});

it("knows what somebody gave to others, themselves or through their Claude", () => {
  const actors = [
    { id: "mira", ownerId: null },
    { id: "claude", ownerId: "mira" },
    { id: "mia", ownerId: null },
  ];
  const isGiven = (createdBy: string, assigneeId: string | null) =>
    isGivenBy({ ...task("one", { assigneeId }), createdBy }, { id: "mira" }, actors);
  expect(isGiven("mira", "mia")).toBe(true);
  expect(isGiven("claude", "mia")).toBe(true);
  expect(isGiven("mira", "claude")).toBe(true);
  expect(isGiven("mira", "mira")).toBe(false);
  expect(isGiven("mira", null)).toBe(false);
  expect(isGiven("claude", "claude")).toBe(false);
  expect(isGiven("mia", "mia")).toBe(false);
});

it("leaves out a step of what has come again meanwhile", () => {
  const main = task("Close the month", { status: "done" }, today);
  const step = task("Print it", { parentId: main.id, dueOn: today });
  const again = { ...main, data: { ...main.data, rhythm: "monthly" as const } };
  expect(tasksToShow([main, step], {}, today)).toContain(step);
  expect(tasksToShow([again, step], {}, today, true)).toEqual([again]);
});

it("comes again on the first of its days that is still ahead", () => {
  // In time, too early and much too late.
  expect(nextDueOn("2026-03-10", "weekly", today)).toBe("2026-03-17");
  expect(nextDueOn("2026-03-12", "every_day", today)).toBe("2026-03-13");
  expect(nextDueOn("2026-01-05", "biweekly", today)).toBe("2026-03-16");
  expect(nextDueOn("2025-11-15", "monthly", today)).toBe("2026-03-15");
  expect(nextDueOn("2025-03-10", "yearly", today)).toBe("2027-03-10");
  expect(nextDueOn(null, "quarterly", today)).toBe("2026-06-10");
  // The last day of a month stays the last one, however long it is.
  expect(nextDueOn("2026-02-28", "monthly", "2026-02-28")).toBe("2026-03-31");
  expect(nextDueOn("2026-01-31", "monthly", "2026-01-31")).toBe("2026-02-28");
  expect(nextDueOn("2026-01-30", "monthly", "2026-01-30")).toBe("2026-02-28");
});
