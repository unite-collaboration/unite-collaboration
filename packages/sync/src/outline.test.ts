import { outlineOf, placeInOutline, rowsWhileDragging } from "@unite/contracts";
import { expect, it } from "vitest";

const document = (id: string, parentId: string | null, position: string) => ({
  id,
  data: { parentId, position },
});
const show = (documents: ReturnType<typeof document>[]) =>
  outlineOf(documents).map(({ item, depth }) => `${depth}${item.id}`);

it("puts documents in order, each with what is inside it", () => {
  const documents = [
    document("b", null, "a2"),
    document("a2", "a", "a2"),
    document("a", null, "a1"),
    document("a1x", "a1", "a1"),
    document("a1", "a", "a1"),
  ];
  expect(show(documents)).toEqual(["0a", "1a1", "2a1x", "1a2", "0b"]);
});

it("loses nothing, whatever a device has seen so far", () => {
  const documents = [
    document("orphan", "unknown", "a1"),
    document("x", "y", "a1"),
    document("y", "x", "a1"),
  ];
  expect(show(documents)).toEqual(["0orphan", "0x", "1y"]);
});

it("copes with thousands, however deep", () => {
  const deep = Array.from({ length: 20_000 }, (_, index) =>
    document(`${index}`, index ? `${index - 1}` : null, "a1"),
  );
  expect(outlineOf(deep).at(-1)?.depth).toBe(19_999);
});

const rows = ["0a", "1b", "2c", "1d", "0e"].map((row) => ({
  id: row.slice(1),
  depth: Number(row[0]),
}));

it("moves something along with what is inside it", () => {
  expect(rowsWhileDragging(rows, "b").map(({ id }) => id)).toEqual(["a", "b", "d", "e"]);
});

it.each([
  // Dragged, dropped on, steps to the right, and where it is then.
  ["e", "e", 0, { depth: 0, parentId: null, afterId: "a" }],
  ["e", "e", 1, { depth: 1, parentId: "a", afterId: "d" }],
  ["e", "e", 9, { depth: 2, parentId: "d", afterId: null }],
  ["e", "b", 0, { depth: 1, parentId: "a", afterId: null }],
  ["e", "c", 0, { depth: 2, parentId: "b", afterId: null }],
  ["a", "e", 0, { depth: 0, parentId: null, afterId: "e" }],
  ["b", "d", 0, { depth: 1, parentId: "a", afterId: "d" }],
  ["b", "a", 0, { depth: 0, parentId: null, afterId: null }],
  ["d", "d", -5, { depth: 0, parentId: null, afterId: "a" }],
] as const)("puts %s on %s, %i to the right", (id, overId, steps, place) => {
  expect(placeInOutline(rows, id, overId, steps)).toEqual(place);
});

it("knows nothing about what is not there", () => {
  expect(placeInOutline(rows, "z", "a", 0)).toBeUndefined();
});
