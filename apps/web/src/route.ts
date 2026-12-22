import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

/** The current page, such as `#/documents/<id>`. Links are ordinary `<a href="#/…">`. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash || "#/tasks");

/** The parts of the address: `#/tasks/<id>?who=me`. */
export function useAddress() {
  const [path = "", query = ""] = useRoute().split("?");
  const [, section, id] = path.split("/");
  return { section, id: id || undefined, query };
}
