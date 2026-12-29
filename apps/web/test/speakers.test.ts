import type { Utterance } from "@unite/contracts";
import { describe, expect, it } from "vitest";
import { freeLabel, speakersOf, tellingOf, turnOf } from "../src/lib/speakers";

const attendees = new Map([
  ["mara", {}],
  ["ben", {}],
]);
/** `1` for the first voice, `1:mara` if that is Mara. */
const meeting = (...voices: string[]): Utterance[] =>
  voices.map((voice, index) => {
    const [number, attendeeId = null] = voice.split(":");
    return { id: `${index}`, at: index, speaker: `Person ${number}`, attendeeId, text: voice };
  });
const idsOf = (said: Utterance[]) => said.map(({ id }) => id).join("");

describe("who speaks", () => {
  it("shows a person once, however many voices they have", () => {
    const all = speakersOf(meeting("1:mara", "2:mara", "3:ben", "4:mara"), attendees);
    expect(all.map(({ attendeeId, said }) => [attendeeId, idsOf(said)])).toEqual([
      ["mara", "013"],
      ["ben", "2"],
    ]);
  });

  it("begins with whoever has no name, also because they are no attendee any more", () => {
    const all = speakersOf(meeting("1:mara", "2", "3:gone", "2"), attendees);
    expect(all.map(({ label, attendeeId }) => [label, attendeeId])).toEqual([
      ["Person 2", undefined],
      ["Person 3", undefined],
      ["Person 1", "mara"],
    ]);
  });

  it("knows where somebody goes on, also with another voice", () => {
    const said = meeting("1", "2:mara", "3:mara", "1", "2:mara");
    expect(idsOf(turnOf(said, "1", attendees))).toBe("12");
    expect(idsOf(turnOf(said, "4", attendees))).toBe("4");
    expect(turnOf(said, "none", attendees)).toEqual([]);
  });

  it("finds a name that is free, and what says most", () => {
    const used = new Set(["Person 1", "Person 3"]);
    expect(freeLabel(used, (number) => `Person ${number}`)).toBe("Person 2");
    expect(tellingOf(meeting("1", "1:mara"))).toBe("1:mara");
    expect(tellingOf([])).toBe("");
  });
});
