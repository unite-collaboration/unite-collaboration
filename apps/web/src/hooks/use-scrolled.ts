import { useSyncExternalStore } from "react";

/** About as far as the title at the top of a page reaches. */
const TITLE = 40;

function subscribe(listener: () => void) {
  addEventListener("scroll", listener, { passive: true });
  return () => removeEventListener("scroll", listener);
}

/** Whether the title of a page is out of sight, so that the bar above has to say where somebody is. */
export const useIsScrolled = () => useSyncExternalStore(subscribe, () => scrollY > TITLE);

/** Whether anything of the page is below the header. */
export const useIsBelowHeader = () => useSyncExternalStore(subscribe, () => scrollY > 2);
