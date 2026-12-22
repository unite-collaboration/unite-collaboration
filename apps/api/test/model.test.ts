import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Helper } from "../src/background/helper.js";
import { VECTOR_SIZE } from "../src/database/schema.js";
import { ModelService } from "../src/search/model.service.js";

const vector = new Array<number>(VECTOR_SIZE).fill(1);
let model: ModelService;

beforeEach(() => {
  vi.stubEnv("SEARCH_MODEL", "on");
  model = new ModelService();
});
afterEach(() => {
  model.onApplicationShutdown();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const isLoading = (message: unknown) => "load" in (message as object);

it("answers the first search after a restart, even if there is nothing new to index", async () => {
  const call = vi
    .spyOn(Helper.prototype, "call")
    .mockImplementation(async (message) => (isLoading(message) ? undefined : [vector]));
  const answers = await Promise.all([model.ofQuery("one"), model.ofQuery("two")]);
  expect(answers).toEqual([vector, vector]);
  expect(call.mock.calls.filter(([message]) => isLoading(message))).toHaveLength(1);
});

it("does not let a search wait for a download", async () => {
  vi.useFakeTimers();
  vi.spyOn(Helper.prototype, "call").mockImplementation(() => new Promise(() => {}));
  const answer = model.ofQuery("one");
  await vi.advanceTimersByTimeAsync(6_000);
  expect(await answer).toBeUndefined();
});

it("does not try to load the model with every search if that fails", async () => {
  const call = vi.spyOn(Helper.prototype, "call").mockRejectedValue(new Error("No connection"));
  await expect(model.ofQuery("one")).rejects.toThrow("No connection");
  expect(await model.ofQuery("two")).toBeUndefined();
  expect(call).toHaveBeenCalledTimes(1);
});
