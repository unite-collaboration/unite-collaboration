import { useMemo, useSyncExternalStore } from "react";

const KEY = "unite:opened";
/** More than anybody sees, because some of them may be gone. */
const MAX = 20;

const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) ?? "";

/** Keeps which documents were opened last on this device, as ids only. */
export function rememberOpened(id: string) {
  const ids = read().split(" ").filter(Boolean);
  if (ids[0] === id) return;
  localStorage.setItem(KEY, [id, ...ids.filter((each) => each !== id)].slice(0, MAX).join(" "));
  for (const listener of listeners) listener();
}

/** Goes with the copy on this device. */
export const forgetOpened = () => localStorage.removeItem(KEY);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The last one first. */
export function useOpened() {
  const ids = useSyncExternalStore(subscribe, read);
  return useMemo(() => ids.split(" ").filter(Boolean), [ids]);
}
