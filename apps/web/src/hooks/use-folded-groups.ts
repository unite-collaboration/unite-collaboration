import { useSyncExternalStore } from "react";

const KEY = "unite:folded-groups";
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) ?? "";

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Which groups of the sidebar somebody has folded on this device, by the first place in each. */
export function useFoldedGroups() {
  const text = useSyncExternalStore(subscribe, read);
  const folded = text.split(" ").filter(Boolean);
  const setFolded = (group: string, isFolded: boolean) => {
    const others = folded.filter((each) => each !== group);
    localStorage.setItem(KEY, (isFolded ? [...others, group] : others).join(" "));
    for (const listener of listeners) listener();
  };
  return { folded, setFolded };
}
