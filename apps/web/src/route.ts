import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

/** The current page, such as `#/documents/<id>`. Links are ordinary `<a href="#/…">`. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash || "#/tasks");
