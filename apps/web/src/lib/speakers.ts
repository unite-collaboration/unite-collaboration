import type { Utterance } from "@unite/contracts";

/**
 * Somebody who speaks in a transcript. A recording only knows voices, and one person can have several of them: one for each
 * part of a meeting, or because they sounded different for a while. People see the person, once.
 */
export interface Speaker {
  key: string;
  /** The attendee they are, if somebody has said so. */
  attendeeId: string | undefined;
  /** What the transcript calls them if nobody knows who it is. */
  label: string;
  said: Utterance[];
}

/** By person, or as long as nobody knows them, by voice. Who is no attendee any more is nobody. */
export const speakerKey = (
  { speaker, attendeeId }: Utterance,
  attendees: ReadonlyMap<string, unknown>,
) => (attendeeId && attendees.has(attendeeId) ? `attendee/${attendeeId}` : `voice/${speaker}`);

/** Whoever still needs a name comes first, then everybody in the order in which they speak. */
export function speakersOf(
  utterances: readonly Utterance[],
  attendees: ReadonlyMap<string, unknown>,
): Speaker[] {
  const found = new Map<string, Speaker>();
  for (const each of utterances) {
    const key = speakerKey(each, attendees);
    const known = found.get(key);
    if (known) known.said.push(each);
    else {
      const attendeeId = key.startsWith("attendee/") ? (each.attendeeId ?? undefined) : undefined;
      found.set(key, { key, attendeeId, label: each.speaker, said: [each] });
    }
  }
  const all = [...found.values()];
  return [
    ...all.filter(({ attendeeId }) => !attendeeId),
    ...all.filter(({ attendeeId }) => attendeeId),
  ];
}

/** What somebody said from there on, until somebody else speaks. */
export function turnOf(
  utterances: readonly Utterance[],
  id: string,
  attendees: ReadonlyMap<string, unknown>,
): Utterance[] {
  const start = utterances.findIndex((each) => each.id === id);
  const first = utterances[start];
  if (!first) return [];
  const key = speakerKey(first, attendees);
  const end = utterances.findIndex(
    (each, index) => index > start && speakerKey(each, attendees) !== key,
  );
  return utterances.slice(start, end < 0 ? undefined : end);
}

/** What says most about who it is: the longest of what they said. */
export const tellingOf = (said: readonly Utterance[]) =>
  said.reduce((most, { text }) => (text.length > most.length ? text : most), "");

/** `Person 3`, if there are two already. */
export function freeLabel(used: ReadonlySet<string>, nameOfUnknown: (number: number) => string) {
  let number = 1;
  while (used.has(nameOfUnknown(number))) number += 1;
  return nameOfUnknown(number);
}
