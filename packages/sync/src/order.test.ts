import {
  comparePositions,
  isPosition,
  lastPosition,
  positionAfter,
  positionBetween,
} from "@unite/contracts";
import { expect, it } from "vitest";

it("moves things anywhere, again and again, without touching others", () => {
  let list = Array.from({ length: 5 }, (_, index) => ({
    id: String(index),
    data: { position: `a${index}` },
  }));
  let expected = list.map(({ id }) => id);
  let seed = 7;
  const next = (limit: number) => {
    seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
    return Math.floor(seed / 65_536) % limit;
  };
  for (let step = 0; step < 2_000; step++) {
    const id = String(next(5));
    const others = expected.filter((each) => each !== id);
    const index = next(5) - 1;
    const position = positionAfter(
      list.filter((each) => each.id !== id),
      others[index] ?? null,
    );
    expect(isPosition(position)).toBe(true);
    list = list.map((each) => (each.id === id ? { id, data: { position } } : each));
    expected = others.toSpliced(index + 1, 0, id);
    expect(list.toSorted(comparePositions).map((each) => each.id)).toEqual(expected);
  }
  expect(Math.max(...list.map(({ data }) => data.position.length))).toBeLessThan(1_000);
});

it("goes behind those who share a place", () => {
  const list = ["a", "b", "c"].map((id, index) => ({ id, data: { position: `a${index >> 1}` } }));
  const position = positionAfter(list, "a");
  expect(position > "a0" && position < "a1").toBe(true);
});

it("knows what a position is", () => {
  expect(["a0", "b00", "Zz", "a0V", "zz".padEnd(27, "z")].map(isPosition)).toEqual(
    Array(5).fill(true),
  );
  expect(["", "a", "0", "a00", "ä0", "a0 ", "1.5"].some(isPosition)).toBe(false);
  expect(isPosition(lastPosition([]))).toBe(true);
  expect(lastPosition(["a5", "a9", "a1"]) > "a9").toBe(true);
  // People who put something at the end at the same time rarely meet.
  const ends = Array.from({ length: 100 }, () => positionBetween("a0", null));
  expect(new Set(ends).size).toBeGreaterThan(20);
});
