import { arrayMove } from "@dnd-kit/sortable";
import { placeInOutline, positionAfter, rowsWhileDragging } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { useClient } from "@/hooks/use-sync";
import { RecordTable } from "./record-table";
import { type Drop, SortableRows } from "./sortable-rows";

interface DocumentTableProps {
  entities: readonly LocalEntity[];
  depths: ReadonlyMap<string, number>;
  search: string;
}

interface Row {
  id: string;
  depth: number;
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
 * All documents, inside of each other. Dragging one up or down changes its place, and to the side what it
 * is inside of. What is inside it goes along.
 */
export function DocumentTable({ entities, depths, search }: DocumentTableProps) {
  const client = useClient();
  const [drag, setDrag] = useState<Drop>();
  /** Shown at once, until it has been stored. */
  const [held, setHeld] = useState<Row[]>();
  const all = entities.map(({ id }) => ({ id, depth: depths.get(id) ?? 0 }));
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
    const siblings = all.flatMap((row, index) => {
      const parent = all.slice(0, index).findLast((above) => above.depth < row.depth)?.id ?? null;
      const document = byId.get(row.id) as LocalEntity<"document"> | undefined;
      return row.id !== id && parent === parentId && document ? [document] : [];
    });
    setHeld(rowsAfter(all, target, depth));
    const position = positionAfter(siblings, afterId);
    await client.update("document", id, { parentId, position }).finally(() => setHeld(undefined));
  }

  return (
    <SortableRows
      ids={rows.map(({ id }) => id)}
      hasLevels
      onDrag={setDrag}
      onDrop={(target) => void drop(target)}
    >
      <RecordTable
        type="document"
        entities={rows.flatMap(({ id }) => byId.get(id) ?? [])}
        depths={depthOf}
        search={search}
        isSortable
      />
    </SortableRows>
  );
}
