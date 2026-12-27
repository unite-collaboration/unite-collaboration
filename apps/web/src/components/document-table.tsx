import { arrayMove } from "@dnd-kit/sortable";
import { placeInOutline, positionAfter, rowsWhileDragging } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { unfoldedRows, useFolded } from "@/hooks/use-folded";
import { useClient } from "@/hooks/use-sync";
import { DocumentList } from "./document-list";
import { type Drop, SortableRows } from "./sortable-rows";

interface DocumentTableProps {
  entities: readonly LocalEntity[];
  depths: ReadonlyMap<string, number>;
  search: string;
  /** What all of them are inside of, if these are not all documents there are. */
  wholeId?: string;
}

interface Row {
  id: string;
  depth: number;
}

/** How many are directly inside of each one that has any. */
function countInside(rows: readonly Row[]) {
  const counts = new Map<string, number>();
  const above: Row[] = [];
  for (const row of rows) {
    while ((above.at(-1)?.depth ?? -1) >= row.depth) above.pop();
    const parent = above.at(-1);
    if (parent) counts.set(parent.id, (counts.get(parent.id) ?? 0) + 1);
    above.push(row);
  }
  return counts;
}

/** What the rows are like after something was dropped, with everything that is inside it. */
function rowsAfter(all: readonly Row[], { id, overId }: Drop, depth: number): Row[] {
  const rows = rowsWhileDragging(all, id);
  const stay = new Set(rows.map((row) => row.id));
  const change = depth - (rows.find((row) => row.id === id)?.depth ?? 0);
  const along = all
    .filter((row) => row.id === id || !stay.has(row.id))
    .map((row) => ({ ...row, depth: row.depth + change }));
  const indexOf = (wanted: string) => rows.findIndex((row) => row.id === wanted);
  return arrayMove(rows, indexOf(id), indexOf(overId)).flatMap((row) =>
    row.id === id ? along : [row],
  );
}

/**
 * Documents inside of each other: all there are, or all inside of one. Dragging one up or down changes its place, and to the side what it
 * is inside of. What is inside it goes along.
 */
export function DocumentTable({ entities, depths, search, wholeId }: DocumentTableProps) {
  const client = useClient();
  const [drag, setDrag] = useState<Drop>();
  /** Shown at once, until it has been stored. */
  const [held, setHeld] = useState<Row[]>();
  const everything = entities.map(({ id }) => ({ id, depth: depths.get(id) ?? 0 }));
  const inside = countInside(everything);
  const { folded, setFolded } = useFolded(inside);
  const all = unfoldedRows(everything, folded);
  const place = drag && placeInOutline(all, drag.id, drag.overId, drag.steps);
  const rows = held ?? (drag ? rowsWhileDragging(all, drag.id) : all);
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const depthOf = new Map(rows.map(({ id, depth }) => [id, depth]));
  if (drag && place) depthOf.set(drag.id, place.depth);

  async function drop(target: Drop) {
    const { id, overId, steps } = target;
    const found = placeInOutline(all, id, overId, steps);
    if (!found) return;
    const { parentId, afterId, depth } = found;
    // Also those that are folded away.
    const siblings = everything.flatMap((row, index) => {
      const parent =
        everything.slice(0, index).findLast((above) => above.depth < row.depth)?.id ?? null;
      const document = byId.get(row.id) as LocalEntity<"document"> | undefined;
      return row.id !== id && parent === parentId && document ? [document] : [];
    });
    setHeld(rowsAfter(all, target, depth));
    if (parentId) setFolded(parentId, false);
    const position = positionAfter(siblings, afterId);
    const change = { parentId: parentId ?? wholeId ?? null, position };
    await client.update("document", id, change).finally(() => setHeld(undefined));
  }

  return (
    <SortableRows
      ids={rows.map(({ id }) => id)}
      hasLevels
      onDrag={setDrag}
      onDrop={(target) => void drop(target)}
    >
      <DocumentList
        documents={rows.flatMap(({ id }) => byId.get(id) ?? [])}
        depths={depthOf}
        inside={inside}
        folded={folded}
        onFold={setFolded}
        search={search}
      />
    </SortableRows>
  );
}
