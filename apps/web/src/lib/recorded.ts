import type { Utterance } from "@unite/contracts";
import type { Recorded, VoicePerson } from "./recorder";

/** Who a voice belongs to, as far as anybody knows. */
export interface Speaker {
  /** What the transcript calls them. */
  label: string;
  person?: VoicePerson;
  /** Whom an earlier part of the transcript has them for. */
  attendeeId?: string | null;
}

interface Names {
  recorded: Recorded;
  /** Whoever is signed in on this device. */
  me: VoicePerson | undefined;
  /** An earlier part of the same meeting, which may have been hours ago. */
  before: readonly Utterance[];
  /** Which attendee somebody is, if they are one already. */
  attendeeOf: (person: VoicePerson) => string | undefined;
  /** `Person 1` in the language of whoever records. */
  nameOfUnknown: (number: number) => string;
}

/** A name for each voice, in the order in which they first speak. */
export function namesOf({
  recorded,
  me,
  before,
  attendeeOf,
  nameOfUnknown,
}: Names): Map<string, Speaker> {
  const known = new Map(recorded.voices.map((voice) => [voice.key as string, voice]));
  const inRoom = new Set(
    recorded.lines.map(({ voice }) => voice).filter((voice) => voice.startsWith("room-")),
  );
  const used = new Map(before.map(({ speaker, attendeeId }) => [speaker, attendeeId]));
  const names = new Map<string, Speaker>();
  let number = 0;
  for (const { voice } of recorded.lines) {
    if (names.has(voice)) continue;
    // Whoever spoke before stays the same speaker, so that naming them once is enough.
    const earlier = known.get(voice)?.label;
    if (earlier !== undefined && used.has(earlier)) {
      names.set(voice, { label: earlier, attendeeId: used.get(earlier) ?? null });
      continue;
    }
    // In an online meeting, whoever is alone at this device is whoever it belongs to.
    const isMe = recorded.isOnline && inRoom.size === 1 && inRoom.has(voice);
    const person = known.get(voice)?.person ?? (isMe ? me : undefined);
    if (person) {
      const attendeeId = attendeeOf(person);
      const same = attendeeId && [...used].find(([, id]) => id === attendeeId);
      names.set(voice, same ? { label: same[0], attendeeId } : { label: person.name, person });
      continue;
    }
    do number += 1;
    while (used.has(nameOfUnknown(number)));
    names.set(voice, { label: nameOfUnknown(number) });
  }
  return names;
}

/** How fast people speak, in letters a second. */
const SPEED = 15;

/** Where a second recording of the same meeting goes on, in whole seconds. */
export function endOf(utterances: readonly Utterance[]): number {
  let end = 0;
  for (const { at, text } of utterances)
    if (at !== null) end = Math.max(end, at + text.length / SPEED);
  return Math.ceil(end) && Math.ceil(end) + 1;
}

/** What goes into the transcript. `attendees` leads from the key of a voice to its attendee. */
export const utterancesOf = (
  { lines }: Recorded,
  names: ReadonlyMap<string, Speaker>,
  attendees: ReadonlyMap<string, string>,
  shift: number,
): Utterance[] =>
  lines.map(({ id, at, voice, text }) => ({
    id,
    at: Math.round((at + shift) * 100) / 100,
    speaker: names.get(voice)?.label ?? "",
    attendeeId: attendees.get(voice) ?? null,
    text,
  }));
