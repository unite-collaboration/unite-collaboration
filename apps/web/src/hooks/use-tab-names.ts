import { type PointerEvent, useEffect, useState } from "react";

/** Long enough to read one word after letting go. */
const LINGER_MS = 900;

const tabAt = ({ clientX, clientY }: PointerEvent) =>
  document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-tab]");

/**
 * The tabs have no names, only icons. Whoever puts a finger on one sees its name, also while sliding on to the next, and gets to
 * where they let go. A mouse only has to point.
 */
export function useTabNames() {
  const [named, setNamed] = useState<string>();
  const [start, setStart] = useState<string>();
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(() => setNamed(undefined), LINGER_MS);
    return () => clearTimeout(timer);
  }, [isLeaving]);

  const show = (event: PointerEvent) => {
    setIsLeaving(false);
    setNamed(tabAt(event)?.dataset.tab);
  };
  const leave = () => {
    setStart(undefined);
    setIsLeaving(true);
  };
  return {
    named,
    /** Where the finger is right now, so that it looks chosen already. */
    held: start && named,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        show(event);
        setStart(tabAt(event)?.dataset.tab);
      },
      onPointerMove: (event: PointerEvent) => {
        if (start || event.pointerType === "mouse") show(event);
      },
      onPointerUp: (event: PointerEvent) => {
        const tab = tabAt(event);
        // On the same one, the browser makes a click by itself.
        if (start && tab && tab.dataset.tab !== start) tab.click();
        leave();
      },
      onPointerCancel: leave,
      onPointerLeave: leave,
    },
  };
}
