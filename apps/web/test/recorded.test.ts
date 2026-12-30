import type { Utterance } from "@unite/contracts";
import { describe, expect, it } from "vitest";
import { globe, hotkeyOf, nameOfHotkey } from "../src/lib/hotkeys";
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

const said = (speaker: string, attendeeId: string | null = null): Utterance => ({
  id: speaker,
  at: 0,
  speaker,
  attendeeId,
  text: "",
});

const names = (
  recorded: Recorded,
  before: Utterance[] = [],
  attendeeOf: (person: VoicePerson) => string | undefined = () => undefined,
) =>
  Object.fromEntries(
    [
      ...namesOf({
        recorded,
        me,
        before,
        attendeeOf,
        nameOfUnknown: (number) => `Person ${number}`,
      }),
    ].map(([voice, { label }]) => [voice, label]),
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
    expect(
      names(
        meeting(["room-0", "room-1"]),
        ["Person 1", "Ben", "Person 3"].map((each) => said(each)),
      ),
    ).toEqual({
      "room-0": "Person 2",
      "room-1": "Person 4",
    });
  });
});

describe("a meeting that goes on later", () => {
  const later = meeting(["room-0", "room-1", "room-2"], { "room-1": ben });
  later.voices[0] = { ...later.voices[0], key: "room-0", seconds: 10, label: "Person 2" };

  it("calls the same voices the same, and only new ones something new", () => {
    expect(names(later, [said("Person 1", "x"), said("Person 2", "y")])).toEqual({
      "room-0": "Person 2",
      "room-1": "Ben",
      "room-2": "Person 3",
    });
  });

  it("keeps whom somebody has named, without another speaker for the same person", () => {
    const before = [said("Person 1", "ben"), said("Person 2", "lena")];
    const known = namesOf({
      recorded: later,
      me,
      before,
      attendeeOf: ({ id }) => id,
      nameOfUnknown: (number) => `Person ${number}`,
    });
    expect(known.get("room-0")).toEqual({ label: "Person 2", attendeeId: "lena" });
    expect(known.get("room-1")).toEqual({ label: "Person 1", attendeeId: "ben" });
  });

  it("does not use a name that somebody has corrected away", () => {
    expect(names(later, [said("Person 1")])["room-0"]).toBe("Person 2");
    expect(names(later, [said("Anna"), said("Person 1")])["room-0"]).toBe("Person 2");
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
    const known = namesOf({
      recorded,
      me,
      before: [],
      attendeeOf: () => undefined,
      nameOfUnknown: (number) => `P${number}`,
    });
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
    expect(nameOfHotkey(globe)).toBe("🌐\uFE0E");
  });

  it("never take a letter away", () => {
    expect(hotkeyOf(press("KeyD"))).toBeUndefined();
    expect(hotkeyOf(press("KeyD", "shift"))).toBeUndefined();
    expect(hotkeyOf(press("ControlLeft", "ctrl"))).toBeUndefined();
    expect(hotkeyOf(press("F5"))?.code).toBe(96);
  });
});
