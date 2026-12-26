import { addDays, BODY_FRAGMENT, type EntityDataByType } from "@unite/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { Device, haveSettled, type Member, startWorkspace, write } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Device;
let ben: Device;
let [annaId, benId] = ["", ""];

beforeAll(async () => {
  workspace = await startWorkspace();
  const start = async (name: string): Promise<[Device, Member]> => {
    const member = await workspace.addMember("human", name);
    return [await Device.start(workspace.url, member), member];
  };
  const [first, a] = await start("Anna");
  const [second, b] = await start("Ben");
  [anna, ben, annaId, benId] = [first, second, a.actor.id, b.actor.id];
});

afterAll(async () => {
  anna.crash();
  ben.crash();
  await workspace.stop();
});

const settled = () => haveSettled(workspace, [anna, ben]);
const named = (title: string) =>
  anna.client.list("task").filter((task) => task.data.title === title);
const openOnes = (title: string) => named(title).filter(({ data }) => data.status !== "done");
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Vienna" }).format(new Date());

async function make(title: string, data: Partial<EntityDataByType["task"]> = {}) {
  const { previousId: _, ...given } = data;
  const id = await anna.client.create("task", {
    title,
    status: "next",
    assigneeId: benId,
    rhythm: "weekly",
    ...given,
  });
  await settled();
  return id;
}

async function set(id: string, status: EntityDataByType["task"]["status"]) {
  await ben.client.update("task", id, { status });
  await settled();
}

it("comes again when it is done, with its text and its steps", async () => {
  const due = today();
  const id = await make("Pay wages", { dueOn: due });
  const step = await anna.client.create("task", {
    title: "Ask for hours",
    parentId: id,
    status: "next",
    assigneeId: benId,
    dueOn: addDays(due, -2),
  });
  await write(anna.client, "task", id, "The list is in the folder");
  await settled();
  await set(step, "done");
  await set(id, "done");

  const [next, ...others] = openOnes("Pay wages");
  expect(others).toEqual([]);
  expect(next?.data).toMatchObject({
    status: "next",
    assigneeId: benId,
    rhythm: "weekly",
    dueOn: addDays(due, 7),
    closedAt: null,
    previousId: id,
  });
  // Anna gave it to Ben, also this time.
  expect(next?.createdBy).toBe(annaId);
  const steps = openOnes("Ask for hours");
  expect(steps.map(({ data }) => data)).toMatchObject([
    { parentId: next?.id, status: "next", dueOn: addDays(due, 5), rhythm: null },
  ]);
  const body = await anna.client.openBody("task", next?.id ?? "");
  expect(body.doc.getXmlFragment(BODY_FRAGMENT).toString()).toContain("The list is in the folder");
  body.close();
  // Nobody has to hear about it.
  const news = ben.client.list("notification").filter(({ data }) => data.aboutId === next?.id);
  expect(news).toEqual([]);
});

it("is there once, also if it is opened again and done again", async () => {
  const id = await make("Water plants");
  await set(id, "done");
  expect(openOnes("Water plants")).toHaveLength(1);
  await set(id, "next");
  expect(named("Water plants").map((task) => task.id)).toEqual([id]);
  await set(id, "done");
  expect(openOnes("Water plants")).toHaveLength(1);

  // What somebody has worked on stays.
  const [next] = openOnes("Water plants");
  await anna.client.create("comment", { targetId: next?.id ?? "", body: "Already bought some" });
  await settled();
  await set(id, "next");
  expect(openOnes("Water plants")).toHaveLength(2);
  await set(id, "done");
  expect(openOnes("Water plants").map((task) => task.id)).toEqual([next?.id]);
});

it("starts from the beginning after it had to wait, and ends without a rhythm", async () => {
  const id = await make("Order paper", { status: "waiting", waitingFor: "The supplier" });
  await set(id, "done");
  const [next] = openOnes("Order paper");
  expect(next?.data).toMatchObject({ status: "next", waitingFor: "" });
  await anna.client.update("task", next?.id ?? "", { rhythm: null });
  await settled();
  await set(next?.id ?? "", "done");
  expect(openOnes("Order paper")).toEqual([]);
});

it("makes only one if two people finish it at once", async () => {
  const id = await make("Take out bins");
  ben.goOffline();
  await ben.client.update("task", id, { status: "done" });
  await anna.client.update("task", id, { status: "done" });
  ben.goOnline();
  await settled();
  expect(openOnes("Take out bins")).toHaveLength(1);
});

it("belongs to the main task, not to a step of it", async () => {
  const id = await make("Close the month");
  const step = await anna.client.create("task", {
    title: "Print",
    parentId: id,
    rhythm: "every_day",
  });
  await settled();
  expect(anna.client.get(step)?.data).toMatchObject({ rhythm: null });
});

it("goes on without the one before it", async () => {
  const id = await make("Check backups", { rhythm: "monthly" });
  await set(id, "done");
  const [next] = openOnes("Check backups");
  await anna.client.delete("task", id);
  await anna.client.erase("task", id);
  await settled();
  for (const { client } of [anna, ben]) {
    expect(client.get(next?.id ?? "")?.data).toMatchObject({ previousId: null, status: "next" });
  }
  await set(next?.id ?? "", "done");
  expect(openOnes("Check backups")).toHaveLength(1);
});
