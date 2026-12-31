import { expect, it } from "vitest";
import { Memory } from "../src/assets/memory.js";

it("lets go of what nobody has used for the longest time", () => {
  const memory = new Memory<string>(10);
  memory.set("a", "A", 4);
  memory.set("b", "B", 4);
  expect(memory.get("a")).toBe("A");
  memory.set("c", "C", 4);
  expect(["a", "b", "c"].map((key) => memory.get(key))).toEqual(["A", undefined, "C"]);
});

it("counts what takes the place of something only once, and keeps the latest whatever its size", () => {
  const memory = new Memory<string>(10);
  memory.set("a", "A", 4);
  memory.set("a", "A2", 5);
  memory.set("b", "B", 5);
  expect([memory.get("a"), memory.get("b")]).toEqual(["A2", "B"]);
  memory.set("large", "L", 50);
  expect([memory.get("a"), memory.get("b"), memory.get("large")]).toEqual([
    undefined,
    undefined,
    "L",
  ]);
});
