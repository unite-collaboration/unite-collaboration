/** The colours of the logo, from the left to the right, as `Tone.colours` in the app. */
const TONES = ["#8b5cf6", "#f43f5e", "#fbbf24", "#34d399"];

/** The colour at a place from 0 to 1. */
export function toneAt(place: number) {
  const step = Math.min(Math.max(place, 0), 1) * (TONES.length - 1);
  const index = Math.min(Math.floor(step), TONES.length - 2);
  return `color-mix(in oklab, ${TONES[index + 1]} ${Math.round((step - index) * 100)}%, ${TONES[index]})`;
}

/** A number that looks like chance, and is the same in every build. */
export const chance = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};
