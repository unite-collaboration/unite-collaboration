import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

/** The current page, such as `#/documents/<id>`. Links are ordinary `<a href="#/…">`. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash || "#/today");

const BESIDE = "beside";
const BESIDE_PANEL = "beside-panel";

/**
 * The parts of the address: `#/tasks/<id>?who=me`. `beside` is a record that is open in the drawer, with
 * `besidePanel` as what is open of it. They are not part of `query`, so that links which keep the filter of a page do not
 * take them along.
 */
export function useAddress() {
  const [path = "", query = ""] = useRoute().split("?");
  const [, section, id] = path.split("/");
  const params = new URLSearchParams(query);
  const beside = params.get(BESIDE) ?? undefined;
  const besidePanel = params.get(BESIDE_PANEL) ?? "";
  params.delete(BESIDE);
  params.delete(BESIDE_PANEL);
  return {
    section,
    id: id || undefined,
    query: beside ? params.toString() : query,
    beside,
    besidePanel,
  };
}

/** Opens a record in the drawer on the right, on top of the page somebody is on. */
export function openBeside(id: string) {
  if (!location.hash.startsWith("#/")) location.hash = "#/today";
  setQuery({ [BESIDE]: id, [BESIDE_PANEL]: "" });
}

export const closeBeside = () => setQuery({ [BESIDE]: "", [BESIDE_PANEL]: "" });

/** In the address as well, so that whoever follows a link and comes back finds the drawer as it was. */
export const showPanelBeside = (panel: string) => setQuery({ [BESIDE_PANEL]: panel });

/** Whether this is the page of a record, and not only a page it is open beside. */
export const isPageOf = (id: string) => (location.hash.split("?")[0] ?? "").endsWith(`/${id}`);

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
