import { type EntityType, hasBody, type TypeWithBody } from "./entities.js";

/*
 * What a text is made of, beyond what the editor knows by itself. The editor in the app, the server and
 * agents all go by this, so that nothing gets lost between them.
 */

/** The texts of a meeting. Everything else has only one. `notes` is what every record has. */
export const textParts = ["preparation", "notes", "result"] as const;
export type TextPartName = (typeof textParts)[number];

export const textPartsOf = (type: EntityType): readonly TextPartName[] =>
  type === "meeting" ? textParts : hasBody(type) ? ["notes"] : [];

/** Name of the XML fragment inside the Yjs document. The first text ever is still called "body". */
export const fragmentNameOf = (part: TextPartName) => (part === "notes" ? "body" : part);

/**
 * What the further texts of a meeting start with. Has to be the same bytes everywhere for the same reason
 * as `EMPTY_BODY`, and is applied together with it.
 */
export const EMPTY_PARTS =
  "AQ4CAAcBC3ByZXBhcmF0aW9uAwpibG9ja0dyb3VwBwACAAMOYmxvY2tDb250YWluZXIHAAIBAwlwYXJhZ3JhcGgoAAICD2JhY2tncm91bmRDb2xvcgF3B2RlZmF1bHQoAAICCXRleHRDb2xvcgF3B2RlZmF1bHQoAAICDXRleHRBbGlnbm1lbnQBdwRsZWZ0KAACAQJpZAF3EXByZXBhcmF0aW9uLXN0YXJ0BwEGcmVzdWx0AwpibG9ja0dyb3VwBwACBwMOYmxvY2tDb250YWluZXIHAAIIAwlwYXJhZ3JhcGgoAAIJD2JhY2tncm91bmRDb2xvcgF3B2RlZmF1bHQoAAIJCXRleHRDb2xvcgF3B2RlZmF1bHQoAAIJDXRleHRBbGlnbm1lbnQBdwRsZWZ0KAACCAJpZAF3DHJlc3VsdC1zdGFydAA=";

/**
 * Somebody or something named in a text. What counts is the id: the title is only what it was called
 * when it was written, for when it is gone.
 */
export const mentionConfig = {
  type: "mention",
  propSchema: {
    /** Type of the record, or "member". */
    entity: { default: "" },
    id: { default: "" },
    title: { default: "" },
  },
  content: "none",
} as const;
export const MEMBER = "member";

export const calloutColors = ["gray", "blue", "violet", "amber", "green", "red"] as const;
export type CalloutColor = (typeof calloutColors)[number];

/** Something that stands out. What else is in it are the blocks inside of it. */
export const calloutConfig = {
  type: "callout",
  propSchema: {
    icon: { default: "💡" },
    color: { default: "blue", values: calloutColors },
  },
  content: "inline",
} as const;

/** One contribution to a conversation, as it was recorded. */
export interface Utterance {
  id: string;
  /** Seconds since the beginning. Not known for older recordings. */
  at: number | null;
  /** What the recording calls whoever speaks. */
  speaker: string;
  /** Who that is, among those who took part in the meeting. */
  attendeeId: string | null;
  text: string;
}

/** Name of the list inside the Yjs document of a transcript. Each entry is a map. */
export const UTTERANCES = "utterances";
export const MAX_UTTERANCE_LENGTH = 20_000;

/** The parts of a Yjs map that are needed to read one, so that this package does not need Yjs. */
interface MapLike {
  get(key: string): unknown;
}

/** Other devices may have written anything, so nothing is taken for granted. */
export function readUtterance(entry: unknown): Utterance | undefined {
  if (typeof entry !== "object" || entry === null || !("get" in entry)) return undefined;
  const map = entry as MapLike;
  const [id, at, attendeeId] = [map.get("id"), map.get("at"), map.get("attendeeId")];
  return {
    id: String(id ?? ""),
    at: typeof at === "number" && Number.isFinite(at) ? at : null,
    speaker: String(map.get("speaker") ?? ""),
    attendeeId: typeof attendeeId === "string" ? attendeeId : null,
    text: String(map.get("text") ?? ""),
  };
}

/** When something with as many of these words as possible was said, or null if that is not known. */
export function placeOfWords(all: readonly Utterance[], words: readonly string[]): number | null {
  let [most, at] = [0, null as number | null];
  for (const each of all) {
    const said = each.text.toLowerCase();
    const count = words.filter((word) => said.includes(word)).length;
    if (count > most) [most, at] = [count, each.at];
  }
  return at;
}

/** 1005 seconds are "16:45". */
export function describeTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const [hours, minutes, rest] = [
    Math.floor(whole / 3_600),
    Math.floor(whole / 60) % 60,
    whole % 60,
  ];
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

const TIME = "(?:(\\d{1,2}):)?(\\d{1,3}):([0-5]\\d)";
const ANY_TIME = "(?:\\d{1,2}:)?\\d{1,3}:[0-5]\\d";
/** Several can be in one pair of brackets, and from one to another is two of them. */
const TIMES = new RegExp(`\\[${ANY_TIME}(?:\\s*[,;–-]\\s*${ANY_TIME})*\\]`, "g");

/** Such as [16:45], [1:02:03] or [16:45, 1:02:03] in a text: places in the transcript. */
export function findTimes(text: string): { start: number; end: number; at: number }[] {
  return [...text.matchAll(TIMES)].flatMap((group) => {
    const times = [...group[0].matchAll(new RegExp(TIME, "g"))];
    // Alone, the brackets are a part of it, so that there is more to click on.
    const edge = times.length === 1 ? 1 : 0;
    return times.map((match) => ({
      start: group.index + match.index - edge,
      end: group.index + match.index + match[0].length + edge,
      at: Number(match[1] ?? 0) * 3_600 + Number(match[2]) * 60 + Number(match[3]),
    }));
  });
}

/** Types that have a Yjs document: a text, or in the case of a transcript, a list. */
export type TypeWithDoc = TypeWithBody | "transcript";
