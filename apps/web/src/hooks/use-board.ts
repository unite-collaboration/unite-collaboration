import {
  type CollisionDetection,
  closestCenter,
  closestCorners,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  getFirstCollision,
  pointerWithin,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useCallback, useEffect, useRef, useState } from "react";
import { holdClicks, isSlowTap } from "./use-drag";

/** Which cards are in which column, by their ids. */
type Cards = Record<string, string[]>;

interface BoardOptions {
  cards: Cards;
  /** Whether people decide about the order within a column. */
  isOrdered: boolean;
  onMove: (id: string, columnId: string, afterId: string | null) => Promise<unknown>;
  /** For a finger that stayed on a card for a moment without moving it. */
  onOpen: (id: string) => void;
}

const columnOf = (cards: Cards, id: UniqueIdentifier) =>
  id in cards ? String(id) : Object.keys(cards).find((column) => cards[column]?.includes(`${id}`));

/**
 * Dragging cards across columns. As long as somebody does, the board shows what it would be like, and
 * nothing changes for others.
 */
export function useBoard({ cards: actual, isOrdered, onMove, onOpen }: BoardOptions) {
  const [held, setHeld] = useState<Cards>();
  const [activeId, setActiveId] = useState<string>();
  const cards = held ?? actual;
  const lastOver = useRef<UniqueIdentifier | null>(null);
  /** Right after a card changed the column, everything is still moving, and nothing is where it seems. */
  const hasJustMoved = useRef(false);
  const letClicksGo = useRef<() => void>(undefined);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      hasJustMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [held]);

  const findPlace: CollisionDetection = useCallback(
    (args) => {
      // The keyboard has no pointer.
      if (!args.pointerCoordinates) return closestCorners(args);
      const columns = args.droppableContainers.filter(({ id }) => id in cards);
      const column = getFirstCollision(
        pointerWithin({ ...args, droppableContainers: columns }),
        "id",
      );
      if (column !== null && !hasJustMoved.current) {
        const inside = args.droppableContainers.filter(({ id }) =>
          cards[column]?.includes(String(id)),
        );
        const { y } = args.pointerCoordinates;
        const isBelowAll = inside.every(({ id }) => (args.droppableRects.get(id)?.bottom ?? 0) < y);
        const [closest] = isBelowAll ? [] : closestCenter({ ...args, droppableContainers: inside });
        lastOver.current = closest?.id ?? column;
      }
      return lastOver.current === null ? [] : [{ id: lastOver.current }];
    },
    [cards],
  );

  const reset = () => {
    letClicksGo.current?.();
    letClicksGo.current = undefined;
    setHeld(undefined);
    setActiveId(undefined);
    lastOver.current = null;
  };

  function over({ active, over, delta }: DragOverEvent) {
    if (!over || !held) return;
    const id = String(active.id);
    const from = columnOf(held, id);
    const to = columnOf(held, over.id);
    if (!from || !to || from === to) return;
    const target = held[to] ?? [];
    const place = target.indexOf(String(over.id));
    const middle = over.rect.top + over.rect.height / 2;
    const top = active.rect.current.translated?.top ?? delta.y;
    const index = place < 0 ? target.length : place + (top > middle ? 1 : 0);
    hasJustMoved.current = true;
    setHeld({
      ...held,
      [from]: (held[from] ?? []).filter((each) => each !== id),
      [to]: target.toSpliced(index, 0, id),
    });
  }

  async function end(event: DragEndEvent) {
    const { active, over } = event;
    const id = String(active.id);
    if (isSlowTap(event)) {
      reset();
      return onOpen(id);
    }
    const column = held && columnOf(held, id);
    if (!over || !held || !column) return reset();
    let order = held[column] ?? [];
    const isSameColumn = actual[column]?.includes(id);
    if (isOrdered) {
      const from = order.indexOf(id);
      const to = over.id === column ? order.length - 1 : order.indexOf(String(over.id));
      if (to >= 0) order = arrayMove(order, from, to);
    }
    setHeld({ ...held, [column]: order });
    setActiveId(undefined);
    const index = order.indexOf(id);
    if (!isSameColumn || (isOrdered && actual[column]?.indexOf(id) !== index)) {
      // Until this is through, the card stays where it was dropped.
      await onMove(id, column, order[index - 1] ?? null);
    }
    reset();
  }

  return {
    cards,
    activeId,
    handlers: {
      collisionDetection: findPlace,
      onDragStart: ({ active }: DragStartEvent) => {
        letClicksGo.current = holdClicks();
        setHeld(actual);
        setActiveId(String(active.id));
      },
      onDragOver: over,
      onDragEnd: (event: DragEndEvent) => void end(event),
      onDragCancel: reset,
    },
  };
}
