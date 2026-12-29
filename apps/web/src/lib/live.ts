import type { LiveLine } from "./recorder";

export interface NamedLine extends LiveLine {
  /** Stays the same while the line grows. */
  key: string;
  /** Empty as long as nobody knows who it is. */
  name: string;
}

interface Names {
  /** Whoever is signed in on this device. */
  me: string;
  /** Somebody of the others, before it is known who. */
  others: string;
  nameOfUnknown: (number: number) => string;
}

/**
 * Who says what while a meeting goes on. The names are those the transcript will begin with: numbers in the order in which
 * people first speak, and in an online meeting whoever is alone at this device is whoever it belongs to.
 */
export function nameLines(
  lines: readonly LiveLine[],
  { me, others, nameOfUnknown }: Names,
): NamedLine[] {
  const ordered = lines.toSorted((a, b) => a.at - b.at);
  const isOnline = ordered.some(({ track }) => track === "others");
  const inRoom = new Set(
    ordered.flatMap(({ track, voice }) => (track === "room" && voice !== undefined ? [voice] : [])),
  );
  const isAlone = isOnline && inRoom.size < 2;
  const names = new Map<string, string>();
  const nameOf = ({ track, voice }: LiveLine) => {
    if (track === "room" && isAlone) return me;
    if (voice === undefined) return track === "others" ? others : "";
    const key = `${track}-${voice}`;
    if (!names.has(key)) names.set(key, nameOfUnknown(names.size + 1));
    return names.get(key) ?? "";
  };
  return ordered.map((line) => ({ ...line, key: `${line.track}-${line.at}`, name: nameOf(line) }));
}
