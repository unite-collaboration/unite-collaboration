import { generateKeyBetween } from "fractional-indexing";

/** Where the first thing in a list is. */
export const FIRST_POSITION = "a0";

/** Compares the way the database does. Do not use `localeCompare`, it has other ideas about letters. */
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Placed {
  id: string;
  data: { position: string };
}

export const comparePositions = (a: Placed, b: Placed) =>
  compare(a.data.position, b.data.position) || compare(a.id, b.id);

export function isPosition(text: string) {
  if (!/^[A-Za-z][0-9A-Za-z]+$/.test(text)) return false;
  try {
    generateKeyBetween(text, null);
    return true;
  } catch {
    return false;
  }
}

/** Halvings on top of the one that is needed. Makes it unlikely that two devices choose the same. */
const ROUNDS = 6;

/**
 * A position between two others, or before or after everything if one is null. There is always room, so
 * moving something never touches anything else. Chance decides where exactly, so that things two people
 * put into the same place without a connection do not end up on the same spot.
 */
export function positionBetween(before: string | null, after: string | null): string {
  let [low, high] = [before, after];
  let result = generateKeyBetween(low, high);
  for (let round = 0; round < ROUNDS; round++) {
    if (Math.random() < 0.5) low = result;
    else high = result;
    result = generateKeyBetween(low, high);
  }
  return result;
}

/** The position for something that should come right after `afterId`, or first if that is null. */
export function positionAfter(siblings: readonly Placed[], afterId: string | null): string {
  const sorted = siblings.toSorted(comparePositions);
  const before = afterId === null ? null : sorted.find(({ id }) => id === afterId)?.data.position;
  if (before === undefined) return lastPosition(sorted.map(({ data }) => data.position));
  // Two may share a place after all. There is no room between them, so it goes behind both.
  const after = sorted.find(({ data }) => before === null || data.position > before);
  return positionBetween(before, after?.data.position ?? null);
}

/** The position after everything there is. */
export function lastPosition(positions: Iterable<string>): string {
  let last: string | null = null;
  for (const each of positions) if (last === null || each > last) last = each;
  return positionBetween(last, null);
}
