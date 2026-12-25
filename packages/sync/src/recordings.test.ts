import { MAX_UTTERANCE_LENGTH, readRecording } from "@unite/contracts";
import { describe, expect, it } from "vitest";

describe("reading what another program made of a recording", () => {
  it("reads WebVTT, and puts pieces of a sentence together", () => {
    const file = `\ufeffWEBVTT

NOTE made by a machine

intro
00:00:01.000 --> 00:00:03.000 align:start
<v Anna Berger>We should &amp; will</v>

00:00:03.000 --> 00:00:05.000
<v Anna Berger>begin with the <i>shop</i>.</v>

00:00:05.500 --> 00:00:07.000
<v Ben>Fine.</v>

01:02:03.000 --> 01:02:05.000
<v Ben>One more thing</v>`;
    expect(readRecording(file)).toEqual([
      { at: 1, speaker: "Anna Berger", text: "We should & will begin with the shop." },
      { at: 5, speaker: "Ben", text: "Fine." },
      { at: 3723, speaker: "Ben", text: "One more thing" },
    ]);
  });

  it("reads SubRip, with lines from Windows and names in the text", () => {
    const file = [
      "1",
      "00:00:01,000 --> 00:00:03,000",
      "Anna: Good morning.",
      "How are you?",
      "",
      "2",
      "00:00:04,200 --> 00:00:05,000",
      "Ben: 42",
    ].join("\r\n");
    expect(readRecording(file)).toEqual([
      { at: 1, speaker: "Anna", text: "Good morning. How are you?" },
      { at: 4, speaker: "Ben", text: "42" },
    ]);
  });

  it.each([
    ["Anna: Hello\n\nBen: Hi\nand welcome", null, null],
    ["[00:12] Anna: Hello\n[1:00:15] Ben: Hi and welcome", 12, 3615],
    ["00:12 Anna: Hello\n00:15 Ben: Hi and welcome", 12, 15],
    ["Anna (00:12): Hello\nBen (00:15): Hi and welcome", 12, 15],
    ["Anna  0:12\nHello\n\nBen  0:15\nHi and\nwelcome", 12, 15],
  ])("reads names and times in text: %j", (file, first, second) => {
    expect(readRecording(file)).toEqual([
      { at: first, speaker: "Anna", text: "Hello" },
      { at: second, speaker: "Ben", text: "Hi and welcome" },
    ]);
  });

  it("does not take a sentence or an address for a name", () => {
    const file = "What I wanted to say is this: we wait\nhttps://example.org\nAt 10:30 we go";
    expect(readRecording(file).map(({ speaker, text }) => [speaker, text])).toEqual(
      file.split("\n").map((line) => ["", line]),
    );
  });

  it("keeps speakers with a number apart", () => {
    expect(readRecording("Speaker 1: Yes\nSpeaker 2: No").map(({ speaker }) => speaker)).toEqual([
      "Speaker 1",
      "Speaker 2",
    ]);
  });

  it("finds nothing in an empty file, and cuts what is too long", () => {
    expect(readRecording("\n \r\n")).toEqual([]);
    expect(readRecording("WEBVTT\n\n")).toEqual([]);
    const parts = readRecording(`Anna: ${"a".repeat(MAX_UTTERANCE_LENGTH + 5)}`);
    expect(parts.map(({ speaker, text }) => [speaker, text.length])).toEqual([
      ["Anna", MAX_UTTERANCE_LENGTH],
      ["Anna", 5],
    ]);
  });
});
