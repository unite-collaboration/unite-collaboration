import { describe, expect, it } from "vitest";
import { isSound, mayHoldSound } from "../src/lib/bring";
import { nameLines } from "../src/lib/live";
import type { LiveLine } from "../src/lib/recorder";

const line = (at: number, track: LiveLine["track"], voice?: number): LiveLine => ({
  at,
  track,
  ...(voice !== undefined && { voice }),
  text: "Yes.",
  isOpen: false,
});
const names = (lines: LiveLine[]) =>
  nameLines(lines, {
    me: "Mara",
    others: "On the computer",
    nameOfUnknown: (number) => `Person ${number}`,
  }).map(({ name }) => name);

describe("A meeting that goes on", () => {
  it("numbers people in one room in the order they speak", () => {
    expect(names([line(4, "room", 0), line(0, "room", 3), line(9, "room", 3)])).toEqual([
      "Person 1",
      "Person 2",
      "Person 1",
    ]);
  });

  it("does not guess who somebody is", () => {
    expect(names([line(0, "room", 0), line(9, "room")])).toEqual(["Person 1", ""]);
  });

  it("knows online who is alone at this device", () => {
    const lines = [line(0, "room"), line(2, "others"), line(4, "others", 1), line(6, "room", 0)];
    expect(names(lines)).toEqual(["Mara", "On the computer", "Person 1", "Mara"]);
    expect(names([...lines, line(8, "room", 1)])).toEqual([
      "",
      "On the computer",
      "Person 1",
      "Person 2",
      "Person 3",
    ]);
  });
});

it("Tells recordings from texts, also without a type", () => {
  for (const name of ["Memo.m4a", "call.MP4", "voice.opus"])
    expect(isSound({ name, type: "" })).toBe(true);
  expect(isSound({ name: "x", type: "audio/x-m4a" })).toBe(true);
  for (const name of ["talk.vtt", "notes.txt", "mp3.pdf"])
    expect(isSound({ name, type: "" })).toBe(false);
});

it("Takes what WebKit does not name before it is dropped", () => {
  const held = (types: string[], ...files: string[]) =>
    mayHoldSound({
      types,
      items: files.map((type) => ({ kind: "file", type })) as unknown as DataTransferItemList,
    });
  expect(held(["Files"])).toBe(true);
  expect(held(["Files"], "")).toBe(true);
  expect(held(["Files"], "video/mp4")).toBe(true);
  expect(held(["Files"], "application/pdf")).toBe(false);
  expect(held(["text/plain"])).toBe(false);
});
