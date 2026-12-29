/** Heard for this long, and in this many meetings, a voice is known as well as it needs to be. */
const ENOUGH_SECONDS = 60;
const ENOUGH_MEETINGS = 3;

/**
 * How much a device has to recognize somebody by, from 0 to 1. Not how often it is right: people sound different from room to
 * room, so several meetings say more than a long one.
 */
export function strengthOf({ seconds = 0, meetings = 0 }: { seconds?: number; meetings?: number }) {
  const heard = Math.min(1, seconds / ENOUGH_SECONDS);
  const varied = Math.min(1, meetings / ENOUGH_MEETINGS);
  return heard * 0.6 + varied * 0.4;
}
