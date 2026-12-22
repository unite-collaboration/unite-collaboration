import { outlineOf } from "@unite/contracts";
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
