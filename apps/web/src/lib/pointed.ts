import { useSyncExternalStore } from "react";
import type { Path } from "./assets";

/** A field somebody wants to get to, from a problem or a page: the form opens what it is in. */
export interface Pointed {
  id: string;
  path: Path;
}

let pointed: Pointed | undefined;
const listeners = new Set<() => void>();
const subscribe = (render: () => void) => {
  listeners.add(render);
  return () => listeners.delete(render);
};

export function pointAt(id: string, path: Path) {
  // Always a new one, so that the same field can be asked for twice.
  pointed = { id, path };
  for (const tell of listeners) tell();
}

export const usePointed = () =>
  useSyncExternalStore(
    subscribe,
    () => pointed,
    () => undefined,
  );
