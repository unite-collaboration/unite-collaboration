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

interface Row {
  id: string;
  depth: number;
}

/** Everything inside of one row, however deep. */
function insideOf(rows: readonly Row[], id: string): Set<string> {
  const start = rows.findIndex((row) => row.id === id);
  const depth = rows[start]?.depth ?? 0;
  const inside = new Set<string>();
  for (const row of rows.slice(start + 1)) {
    if (row.depth <= depth) break;
    inside.add(row.id);
  }
  return inside;
}

/** The rows that stay while one is dragged: what is inside it goes along, and cannot be a place for it. */
export function rowsWhileDragging<T extends Row>(rows: readonly T[], id: string): T[] {
  const inside = insideOf(rows, id);
  return rows.filter((row) => !inside.has(row.id));
}

export interface OutlinePlace {
  depth: number;
  parentId: string | null;
  /** What it comes right after inside its parent, or null if it is the first there. */
  afterId: string | null;
}

/**
 * Where something ends up when it is dropped on the row `overId`, and was moved `steps` to the right. How
 * deep it can be depends on what is above and below: inside of what is above, but not less deep than what
 * is below, which would otherwise change its place as well.
 */
export function placeInOutline(
  all: readonly Row[],
  id: string,
  overId: string,
  steps: number,
): OutlinePlace | undefined {
  const rows = rowsWhileDragging(all, id);
  const from = rows.findIndex((row) => row.id === id);
  const to = rows.findIndex((row) => row.id === overId);
  const moved = rows[from];
  if (!moved || to < 0) return undefined;
  const others = rows.toSpliced(from, 1);
  const above = others.slice(0, to);
  const deepest = (above.at(-1)?.depth ?? -1) + 1;
  const depth = Math.min(deepest, Math.max(others[to]?.depth ?? 0, moved.depth + steps));
  const near = above.findLast((row) => row.depth <= depth);
  const afterId = near?.depth === depth ? near.id : null;
  const parentId = above.findLast((row) => row.depth < depth)?.id ?? null;
  return { depth, parentId, afterId };
}
