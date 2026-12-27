import type { Actor } from "@unite/contracts";

/** The only fixed colours in the app: they stand for people, also in the text they write together. */
const colors = [
  "#1d4ed8",
  "#be123c",
  "#0f766e",
  // No orange: that is Claude.
  "#713f12",
  "#6d28d9",
  "#4d7c0f",
  "#a21caf",
  "#0e7490",
];

/** Every agent, whoever it belongs to and whenever it joined, so that people know it at once. */
export const AGENT_COLOR = "#d97757";

/**
 * Members get colours in the order they joined: the same on every device, and different for as long
 * as there are enough colours.
 */
export function colorOf(actors: readonly Actor[], actorId: string): string {
  const index = actors.findIndex(({ id }) => id === actorId);
  if (actors[index]?.kind === "agent") return AGENT_COLOR;
  return colors[index % colors.length] ?? "#525252";
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => [...word][0] ?? "")
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join("")
    .toUpperCase();
