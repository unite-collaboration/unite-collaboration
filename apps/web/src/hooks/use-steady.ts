import type { LocalEntity } from "@unite/sync";
import { useCallback, useMemo, useRef, useState } from "react";
import { useClient } from "./use-sync";

const STEP = 100;

/**
 * A long list, a part at a time. While somebody edits in it, everything stays in its place: a task must
 * not jump away because its new date belongs elsewhere, or because of what others do.
 */
export function useSteady<E extends LocalEntity>(entities: readonly E[], step = STEP) {
  const client = useClient();
  const [count, setCount] = useState(step);
  const [held, setHeld] = useState<string[]>();
  const all = useMemo(() => {
    if (!held) return entities;
    const known = new Set(held);
    const kept = held.flatMap((id) => (client.get(id) as E | undefined) ?? []);
    return [...kept, ...entities.filter(({ id }) => !known.has(id))];
  }, [client, entities, held]);
  const latest = useRef(entities);
  latest.current = entities;
  // These stay the same, so that rows need not render again.
  const hold = useCallback(
    () => setHeld((current) => current ?? latest.current.map(({ id }) => id)),
    [],
  );
  const release = useCallback(() => setHeld(undefined), []);
  return {
    shown: all.slice(0, count),
    hidden: Math.max(0, all.length - count),
    showMore: () => setCount(count + step),
    hold,
    release,
  };
}
