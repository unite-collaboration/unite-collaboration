import { useSyncExternalStore } from "react";
import { keyboardHeight } from "@/lib/keyboard";

function subscribe(listener: () => void) {
  visualViewport?.addEventListener("resize", listener);
  return () => visualViewport?.removeEventListener("resize", listener);
}

/**
 * How much of the page is behind the keyboard, in pixels. iOS lays it over the page, everywhere else the page gets smaller by
 * itself and this stays at 0.
 */
export const useKeyboardHeight = () => useSyncExternalStore(subscribe, keyboardHeight);
