import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  visualViewport?.addEventListener("resize", listener);
  return () => visualViewport?.removeEventListener("resize", listener);
}

/** Less than that is a bar of the browser. */
const LEAST = 100;

/**
 * How much of the page is behind the keyboard, in pixels. iOS lays it over the page, everywhere else the page gets smaller by
 * itself and this stays at 0.
 */
export const useKeyboardHeight = () =>
  useSyncExternalStore(subscribe, () => {
    const { height = innerHeight, scale = 1 } = visualViewport ?? {};
    const hidden = Math.round(innerHeight - height * scale);
    return hidden > LEAST ? hidden : 0;
  });
