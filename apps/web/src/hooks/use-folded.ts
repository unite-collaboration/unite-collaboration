import { useSyncExternalStore } from "react";
import { useIsPhone } from "./use-mobile";

/** Those that are not as they usually are. */
type Ids = ReadonlySet<string>;

/** Kept until the app is closed, so that the outline is as it was when somebody comes back to it. */
let changed: { onPhone: Ids; elsewhere: Ids } = { onPhone: new Set(), elsewhere: new Set() };
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(where: keyof typeof changed, id: string, isChanged: boolean) {
  if (changed[where].has(id) === isChanged) return;
  const next = new Set(changed[where]);
  if (isChanged) next.add(id);
  else next.delete(id);
  changed = { ...changed, [where]: next };
  for (const listener of listeners) listener();
}

/**
 * The documents whose inside is hidden, of those that have something `inside`. On a phone, that is all of them at first: there is
 * not enough room to see where something is otherwise.
 */
export function useFolded(inside: ReadonlyMap<string, number>) {
  const { onPhone, elsewhere } = useSyncExternalStore(subscribe, () => changed);
  const isPhone = useIsPhone();
  return {
    folded: isPhone ? new Set([...inside.keys()].filter((id) => !onPhone.has(id))) : elsewhere,
    setFolded: isPhone ? unfoldOnPhone : foldElsewhere,
  };
}

const unfoldOnPhone = (id: string, isFolded: boolean) => change("onPhone", id, !isFolded);
const foldElsewhere = (id: string, isFolded: boolean) => change("elsewhere", id, isFolded);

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
