import type { Utterance } from "@unite/contracts";
import { describe, expect, it } from "vitest";
import { hotkeyOf, nameOfHotkey } from "../src/lib/hotkeys";
import { endOf, namesOf, utterancesOf } from "../src/lib/recorded";
import type { Recorded, VoicePerson } from "../src/lib/recorder";

const me: VoicePerson = { kind: "member", id: "me", name: "Mara" };
const ben: VoicePerson = { kind: "contact", id: "ben", name: "Ben" };
type Key = Recorded["voices"][number]["key"];

/** Everybody says one sentence after the other. */
function meeting(
  voices: Key[],
  people: Record<string, VoicePerson> = {},
  isOnline = false,
): Recorded {
  return {
    id: "r",
    meetingId: "m",
    title: "Weekly",
    startedAt: 0,
    seconds: 60,
    isOnline,
    voices: [...new Set(voices)].map((key) => ({
      key,
      seconds: 10,
      ...(people[key] && { person: people[key] }),
    })),
    lines: voices.map((voice, index) => ({
      id: `l${index}`,
      at: index * 2.345,
      voice,
      text: "Yes.",
    })),
  };
}

const names = (recorded: Recorded, taken: string[] = []) =>
  Object.fromEntries(
    [...namesOf({ recorded, me, taken, nameOfUnknown: (number) => `Person ${number}` })].map(
      ([voice, { label }]) => [voice, label],
    ),
  );

describe("the names of the voices", () => {
  it("counts whoever nobody knows, in the order in which they speak", () => {
    expect(names(meeting(["room-3", "room-0", "room-3"]))).toEqual({
      "room-3": "Person 1",
      "room-0": "Person 2",
    });
  });

  it("names whoever is recognized", () => {
    expect(names(meeting(["room-0", "room-1"], { "room-1": ben }))).toEqual({
      "room-0": "Person 1",
      "room-1": "Ben",
    });
  });

  it("knows who is alone at this device in an online meeting", () => {
    expect(names(meeting(["others-0", "room-0", "others-1"], {}, true))).toEqual({
      "others-0": "Person 1",
      "room-0": "Mara",
      "others-1": "Person 2",
    });
  });

  it("does not guess if several are at this device, or in one room", () => {
    expect(names(meeting(["room-0", "room-1", "others-0"], {}, true))).toEqual({
      "room-0": "Person 1",
      "room-1": "Person 2",
      "others-0": "Person 3",
    });
    expect(names(meeting(["room-0"]))).toEqual({ "room-0": "Person 1" });
  });

  it("believes the voice more than the device", () => {
    expect(names(meeting(["room-0", "others-0"], { "room-0": ben }, true))["room-0"]).toBe("Ben");
  });

  it("does not take a name the first part of the meeting uses already", () => {
    expect(names(meeting(["room-0", "room-1"]), ["Person 1", "Ben", "Person 3"])).toEqual({
      "room-0": "Person 2",
      "room-1": "Person 4",
    });
  });
});

describe("the transcript", () => {
  const said = (at: number | null, text: string): Utterance => ({
    id: "",
    at,
    speaker: "",
    attendeeId: null,
    text,
  });

  it("goes on after a first recording", () => {
    expect(endOf([])).toBe(0);
    expect(endOf([said(null, "Without a time")])).toBe(0);
    expect(endOf([said(100, "x".repeat(150)), said(20, "Earlier")])).toBe(111);
  });

  it("keeps the ids, so that nothing is ever written twice", () => {
    const recorded = meeting(["room-0", "room-1"], { "room-1": ben });
    const known = namesOf({ recorded, me, taken: [], nameOfUnknown: (number) => `P${number}` });
    expect(utterancesOf(recorded, known, new Map([["room-1", "attendee"]]), 111)).toEqual([
      { id: "l0", at: 111, speaker: "P1", attendeeId: null, text: "Yes." },
      { id: "l1", at: 113.35, speaker: "Ben", attendeeId: "attendee", text: "Yes." },
    ]);
  });
});

describe("shortcuts", () => {
  const press = (code: string, ...held: string[]) => ({
    code,
    altKey: held.includes("alt"),
    ctrlKey: held.includes("ctrl"),
    metaKey: held.includes("meta"),
    shiftKey: held.includes("shift"),
  });

  it("are written as on a Mac", () => {
    const known = hotkeyOf(press("KeyD", "ctrl", "alt"));
    expect(known).toEqual({ code: 2, alt: true, ctrl: true, meta: false, shift: false });
    expect(known && nameOfHotkey(known)).toBe("⌃⌥D");
    const space = hotkeyOf(press("Space", "meta", "shift"));
    expect(space && nameOfHotkey(space)).toBe("⇧⌘␣");
  });

  it("never take a letter away", () => {
    expect(hotkeyOf(press("KeyD"))).toBeUndefined();
    expect(hotkeyOf(press("KeyD", "shift"))).toBeUndefined();
    expect(hotkeyOf(press("ControlLeft", "ctrl"))).toBeUndefined();
    expect(hotkeyOf(press("F5"))?.code).toBe(96);
  });
});
