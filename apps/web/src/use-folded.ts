import { useSyncExternalStore } from "react";

/** Kept until the app is closed, so that the outline is as it was when somebody comes back to it. */
let folded: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setFolded(id: string, isFolded: boolean) {
  if (folded.has(id) === isFolded) return;
  const next = new Set(folded);
  if (isFolded) next.add(id);
  else next.delete(id);
  folded = next;
  for (const listener of listeners) listener();
}

/** The documents whose inside is hidden. */
export const useFolded = () => ({
  folded: useSyncExternalStore(subscribe, () => folded),
  setFolded,
});

interface Row {
  id: string;
  depth: number;
}

/** Without what is inside something folded, however deep. */
export function unfoldedRows<T extends Row>(rows: readonly T[], folded: ReadonlySet<string>): T[] {
  let hidden = Number.POSITIVE_INFINITY;
  return rows.filter(({ id, depth }) => {
    if (depth > hidden) return false;
    hidden = folded.has(id) ? depth : Number.POSITIVE_INFINITY;
    return true;
  });
}
