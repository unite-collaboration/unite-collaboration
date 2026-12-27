import { outlineOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";

type Document = LocalEntity<"document">;

/** The documents a document is inside of, from the outside in. */
export function documentsAround(documents: readonly Document[], id: string): Document[] {
  const outline = outlineOf(documents);
  const place = outline.findIndex(({ item }) => item.id === id);
  const around: Document[] = [];
  let depth = outline[place]?.depth ?? 0;
  for (let index = place - 1; index >= 0 && depth > 0; index--) {
    const above = outline[index];
    if (!above || above.depth >= depth) continue;
    around.unshift(above.item);
    depth = above.depth;
  }
  return around;
}

/** Everything inside of a document, however deep, in the order of the outline. What is directly inside has no depth. */
export function documentsInside(documents: readonly Document[], id: string) {
  const outline = outlineOf(documents);
  const start = outline.findIndex(({ item }) => item.id === id);
  const depth = outline[start]?.depth ?? 0;
  const after = outline.slice(start + 1);
  const end = after.findIndex((each) => each.depth <= depth);
  return after
    .slice(0, end < 0 ? undefined : end)
    .map((each) => ({ ...each, depth: each.depth - depth - 1 }));
}
