import type { EntityType, RelatedResult, SearchResult } from "@unite/contracts";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { HelperCrashedError } from "../src/background/helper.js";
import { VECTOR_SIZE } from "../src/database/schema.js";
import { ModelService } from "../src/search/model.service.js";
import { toPassages } from "../src/search/passages.js";
import { SearchIndexService } from "../src/search/search-index.service.js";
import { Device, startWorkspace, write } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let token: string;
let device: Device;

/** Stands in for the model: knows two subjects, and puts everything else in between. */
const vectorOf = (text: string) => {
  const vector = new Array<number>(VECTOR_SIZE).fill(0);
  if (/dach|ziegel|gerüst/i.test(text)) vector[0] = 1;
  else if (/katze|kater|tier/i.test(text)) vector[1] = 1;
  else vector[2] = 1;
  return vector;
};
let crashes = 0;

beforeAll(async () => {
  process.env.SEARCH_MODEL = "on";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(ModelService.prototype, "prepare").mockResolvedValue();
  vi.spyOn(ModelService.prototype, "ofPassage").mockImplementation(async (title, text) => {
    if (title === "Crashes the model") {
      crashes++;
      throw new HelperCrashedError("Crashed");
    }
    return vectorOf(`${title} ${text}`);
  });
  vi.spyOn(ModelService.prototype, "ofQuery").mockImplementation(async (text) => vectorOf(text));
  workspace = await startWorkspace();
  const anna = await workspace.addMember("human", "Anna");
  token = anna.token;
  device = await Device.start(workspace.url, anna);
});

afterAll(async () => {
  device.crash();
  await workspace.stop();
  vi.restoreAllMocks();
  process.env.SEARCH_MODEL = "off";
});

async function ask<T>(path: string) {
  const headers = { authorization: `Bearer ${token}` };
  const response = await fetch(`${workspace.url}/api/search${path}`, { headers });
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}
const search = async (text: string) =>
  (await ask<SearchResult>(`?${new URLSearchParams({ text })}`)).matches;
const titles = async (text: string) => (await search(text)).map(({ title }) => title);
const indexed = () =>
  vi.waitFor(
    async () => {
      expect(device.client.pendingCount).toBe(0);
      const { rows } = await workspace.sql.query(
        "select from entity left join search_state on entity_id = id where search_state.seq is distinct from entity.seq",
      );
      expect(rows).toHaveLength(0);
    },
    { timeout: 10_000, interval: 50 },
  );

it("finds words in any form, inside longer words, and with typos", async () => {
  await device.client.create("task", { title: "Angebotserstellung für Müller" });
  const bills = await device.client.create("task", { title: "Rechnungen prüfen" });
  await write(device.client, "task", bills, "Nur die vom Dachdecker");
  const project = await device.client.create("project", { name: "Umbau" });
  await write(device.client, "project", project, "100% fertig_bis Mai");
  await indexed();
  expect(await titles("Angebot")).toEqual(["Angebotserstellung für Müller"]);
  expect(await titles("rechnung")).toEqual(["Rechnungen prüfen"]);
  expect(await titles("Rechnugn")).toEqual(["Rechnungen prüfen"]);
  expect(await titles("die Rechnung vom Dachdecker")).toEqual(["Rechnungen prüfen"]);
  expect(await titles("Rechnung Müller")).toEqual([]);
  expect(await titles("100%")).toEqual(["Umbau"]);
  expect(await titles("fertig_bis")).toEqual(["Umbau"]);
  for (const odd of ["%", "'; drop table entity; --", "\\", "a & | !", "()", "🙂", "\u0000x"]) {
    await search(odd);
  }
});

it("puts titles before texts, and shows the passage that fits", async () => {
  const filler = "Lorem ipsum dolor sit amet. ".repeat(300);
  const notes = await device.client.create("task", { title: "Notizen" });
  await write(device.client, "task", notes, `${filler}Wärmepumpe bestellen. ${filler}`);
  await device.client.create("task", { title: "Wärmepumpe" });
  await indexed();
  const found = await search("Wärmepumpe");
  expect(found.map(({ title }) => title)).toEqual(["Wärmepumpe", "Notizen"]);
  expect(found[1]?.snippet).toContain("Wärmepumpe bestellen");
  expect(found[1]?.snippet.length).toBeLessThan(220);
});

it("follows edits, deletions and restores", async () => {
  const id = await device.client.create("task", { title: "Photovoltaik" });
  await indexed();
  expect(await titles("Photovoltaik")).toHaveLength(1);
  await device.client.update("task", id, { title: "Solarthermie" });
  await indexed();
  expect(await titles("Photovoltaik")).toHaveLength(0);
  await device.client.delete("task", id);
  await indexed();
  expect(await titles("Solarthermie")).toHaveLength(0);
  await device.client.restore("task", id, 1);
  await indexed();
  expect(await titles("Photovoltaik")).toHaveLength(1);
});

it("searches in comments, documents and files", async () => {
  const task = await device.client.create("task", { title: "Ausflug" });
  await device.client.create("comment", { targetId: task, body: "Wir nehmen den Zeppelin" });
  await device.client.addFile(new File(["Der Zeppelin fährt um acht"], "Fahrplan.txt"), task);
  await vi.waitFor(async () => expect(await search("Zeppelin")).toHaveLength(2), 10_000);
  expect(await search("Zeppelin")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "comment", title: "Ausflug", targetId: task }),
      expect.objectContaining({ type: "file", title: "Fahrplan.txt", targetId: task }),
    ]),
  );
});

it("finds the same without a connection", async () => {
  const id = await device.client.create("task", { title: "Kaminkehrer" });
  await write(device.client, "task", id, "kommt am Montag");
  await indexed();
  device.goOffline();
  const { matches, offline } = await device.client.search("montag kaminkehrer");
  expect({ offline, titles: matches.map(({ title }) => title) }).toEqual({
    offline: true,
    titles: ["Kaminkehrer"],
  });
  const every = (await device.client.search("zeppelin")).matches;
  expect(every).toHaveLength(2);
  const only = async (type: EntityType) => (await device.client.search("zeppelin", type)).matches;
  for (const { type } of every) {
    const wanted = every.filter((hit) => hit.type === type).map(({ id }) => id);
    expect((await only(type)).map(({ id }) => id)).toEqual(wanted);
    device.goOnline();
    expect((await only(type)).map(({ id }) => id).sort()).toEqual([...wanted].sort());
    device.goOffline();
  }
  expect(await only("invoice")).toEqual([]);
  expect(await device.client.related("Kamin")).toEqual({ available: false, related: [] });
  device.goOnline();
});

it("finds what is about the same thing, and gives up on what crashes the model", async () => {
  await device.client.create("task", { title: "Ziegel bestellen" });
  await device.client.create("task", { title: "Kater abholen" });
  await device.client.create("task", { title: "Crashes the model" });
  await indexed();
  // The model waits until nobody is writing any more.
  await workspace.sql.query(
    "update entity set created_at = created_at - interval '1 minute', updated_at = now() - interval '1 minute'",
  );
  await vi.waitFor(
    async () => {
      workspace.app.get(SearchIndexService).meanings.wake();
      const { rows } = await workspace.sql.query(
        "select from passage where meaning is null and not failed",
      );
      expect(rows).toHaveLength(0);
    },
    { timeout: 40_000, interval: 200 },
  );
  expect(crashes).toBe(3);
  const { available, related } = await ask<RelatedResult>("/related?text=Dachsanierung");
  expect(available).toBe(true);
  expect(related.slice(0, 2).map(({ title }) => title)).toContain("Ziegel bestellen");
  expect(related.slice(0, 2).map(({ title }) => title)).not.toContain("Kater abholen");
  expect(await titles("Crashes")).toEqual(["Crashes the model"]);
}, 60_000);

it("finds what is said in private only for those who are there", async () => {
  const ben = await workspace.addMember("human", "Ben");
  const conversationId = await device.client.create("conversation", { name: "Dachziegel" });
  await device.client.create("message", { conversationId, body: "Das Gerüst steht geheim" });
  await indexed();
  const meanings = workspace.app.get(SearchIndexService).meanings;
  await workspace.sql.query(
    "update entity set created_at = created_at - interval '1 minute', updated_at = now() - interval '1 minute'",
  );
  meanings.wake();
  const path = `/related?${new URLSearchParams({ text: "Ziegel" })}`;
  const related = async () => JSON.stringify((await ask<RelatedResult>(path)).related);
  await vi.waitFor(async () => expect(await related()).toContain("geheim"), { timeout: 10_000 });
  expect(await search("geheim")).toHaveLength(1);
  const own = token;
  token = ben.token;
  expect((await ask<RelatedResult>(path)).available).toBe(true);
  expect(await related()).not.toMatch(/geheim|Dachziegel/);
  expect(await search("geheim")).toEqual([]);
  token = own;
});

it("cuts texts without losing anything", () => {
  const words = Array.from({ length: 5_000 }, (_, index) => `w${index}`);
  for (const separator of [" ", "\n", "\n\n", ". "]) {
    const passages = toPassages(words.join(separator));
    const found = new Set(passages.join(" ").split(/[\s.]+/));
    expect(words.every((word) => found.has(word))).toBe(true);
    expect(Math.max(...passages.map(({ length }) => length))).toBeLessThanOrEqual(1_800);
  }
  expect(toPassages("x".repeat(10_000)).length).toBeLessThan(10);
  expect(toPassages("")).toEqual([""]);
});
