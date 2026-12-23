import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

/** The current page, such as `#/documents/<id>`. Links are ordinary `<a href="#/…">`. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash || "#/today");

/** The parts of the address: `#/tasks/<id>?who=me`. */
export function useAddress() {
  const [path = "", query = ""] = useRoute().split("?");
  const [, section, id] = path.split("/");
  return { section, id: id || undefined, query };
}

/** Changes what is after the question mark, and stays on the page. Empty values are left out. */
export function setQuery(changes: Record<string, string>) {
  const [path = "", query = ""] = location.hash.split("?");
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  // Not a step of its own: going back should leave the page, not undo a filter.
  location.replace(params.size ? `${path}?${params}` : path);
}
