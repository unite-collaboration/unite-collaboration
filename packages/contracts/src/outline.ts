import type { EntityDataByType } from "./entities.js";
import { comparePositions } from "./order.js";

interface Nested {
  id: string;
  data: Pick<EntityDataByType["document"], "parentId" | "position">;
}

/**
 * Documents in the order people gave them, each followed by those inside it. What is inside something that
 * is not in the list, for example because it is in the trash, is shown at the top level.
 */
export function outlineOf<T extends Nested>(documents: readonly T[]): { item: T; depth: number }[] {
  const known = new Set(documents.map(({ id }) => id));
  const inside = new Map<string | null, T[]>();
  for (const each of documents.toSorted(comparePositions)) {
    const { parentId } = each.data;
    const place = parentId && known.has(parentId) ? parentId : null;
    inside.set(place, [...(inside.get(place) ?? []), each]);
  }
  const result: { item: T; depth: number }[] = [];
  const seen = new Set<string>();
  const visit = (start: readonly T[]) => {
    // Not recursive: people may nest as deep as they like.
    const open = start.map((item) => ({ item, depth: 0 })).reverse();
    for (let next = open.pop(); next; next = open.pop()) {
      const { item, depth } = next;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(next);
      const children = inside.get(item.id) ?? [];
      open.push(...children.map((child) => ({ item: child, depth: depth + 1 })).reverse());
    }
  };
  visit(inside.get(null) ?? []);
  // Two devices can put two documents into each other. Until the server has decided, both are shown.
  for (const each of documents) if (!seen.has(each.id)) visit([each]);
  return result;
}
