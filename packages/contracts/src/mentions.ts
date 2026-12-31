import type { Actor, EntityData, Mention } from "./entities.js";
import { withoutRecordLinks } from "./record-links.js";

/**
 * Who can be mentioned by name. Agents of people are called by their own person only, most of them as @claude, so
 * nobody else can have that name here.
 */
export const canBeMentioned = ({ name, ownerId, disabled }: Actor) =>
  !ownerId && !disabled && name.toLowerCase() !== "claude";

export interface FoundMention {
  start: number;
  end: number;
  actor: Actor;
}

/**
 * Where in a text members are mentioned. The longest name wins, so "@Anna Maria" is not Anna. What is
 * in `known` counts more than the names of today: it says who was meant when this was written. If
 * several people have the same name there, they are meant in this order.
 */
export function findMentions(
  text: string,
  actors: readonly Actor[],
  known: readonly Mention[] = [],
): FoundMention[] {
  const byId = new Map(actors.map((actor) => [actor.id, actor]));
  const meant = new Map<string, Actor[]>();
  const add = (name: string, actor: Actor | undefined) => {
    if (actor) meant.set(name.toLowerCase(), [...(meant.get(name.toLowerCase()) ?? []), actor]);
  };
  for (const { actorId, name } of known) {
    const actor = byId.get(actorId);
    if (!actor?.ownerId) add(name, actor);
  }
  for (const actor of actors) {
    if (canBeMentioned(actor) && !meant.has(actor.name.toLowerCase())) add(actor.name, actor);
  }
  const names = [...meant.keys()].sort((a, b) => b.length - a.length);
  const found: FoundMention[] = [];
  const uses = new Map<string, number>();
  for (const { index } of withoutRecordLinks(text).matchAll(/(?<![\p{L}\p{N}_@.])@/gu)) {
    const rest = text.slice(index + 1);
    const name = names.find(
      (each) =>
        rest.slice(0, each.length).toLowerCase() === each &&
        !/^[\p{L}\p{N}_]/u.test(rest.slice(each.length)),
    );
    if (name === undefined) continue;
    const candidates = meant.get(name) ?? [];
    const use = uses.get(name) ?? 0;
    uses.set(name, use + 1);
    const actor = candidates[Math.min(use, candidates.length - 1)];
    if (actor) found.push({ start: index, end: index + 1 + name.length, actor });
  }
  return found;
}

/** The list to keep with a text: whoever is in it, and nobody who is not. */
export function mentionsIn(
  text: string,
  actors: readonly Actor[],
  known: readonly Mention[] = [],
): Mention[] {
  const found = findMentions(text, actors, known);
  const list = new Map(
    found.map(({ start, end, actor }) => [actor.id, text.slice(start + 1, end)] as const),
  );
  return [...list].slice(0, 100).map(([actorId, name]) => ({ actorId, name }));
}

/** Makes `mentions` agree with the text. `known` is who was mentioned before it was changed. */
export function withMentions<T extends EntityData>(
  data: T,
  actors: readonly Actor[],
  known: readonly Mention[] = [],
): T {
  if (!("mentions" in data)) return data;
  // Whoever changed the text may know better than before.
  return { ...data, mentions: mentionsIn(data.body, actors, [...data.mentions, ...known]) };
}
