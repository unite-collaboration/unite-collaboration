import {
  type Announcements,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useClient } from "./use-sync";

type Coordinates = typeof sortableKeyboardCoordinates;

/** After letting go, the browser still sends a click. */
const CLICK_MS = 50;

/**
 * As long as something is dragged, no click follows a link. dnd-kit only keeps such a click from us, but not from the
 * browser, which would then load the whole app anew. Returns what ends it.
 */
export function holdClicks() {
  const hold = (event: MouseEvent) => event.preventDefault();
  addEventListener("click", hold, { capture: true });
  return () => {
    setTimeout(() => removeEventListener("click", hold, { capture: true }), CLICK_MS);
  };
}

/** How far a finger may slip and still not have moved anything. */
const SLIP_PX = 5;

/** A finger that rested long enough to pick something up, but only wanted to tap it. */
export const isSlowTap = ({ activatorEvent, delta }: DragEndEvent) =>
  "touches" in activatorEvent && Math.hypot(delta.x, delta.y) < SLIP_PX;

/**
 * The ways to drag something: with the mouse, with a finger that rests for a moment, so that scrolling
 * still works, and with the space bar and the arrows. Enter stays free, because it opens links.
 */
export function useDragSensors(coordinateGetter: Coordinates = sortableKeyboardCoordinates) {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
}

/** What is said to those who cannot see it. `places` are names of what is not a record. */
export function useAnnouncements(places: ReadonlyMap<UniqueIdentifier, string> = new Map()) {
  const client = useClient();
  const nameOf = (id: UniqueIdentifier) => places.get(id) ?? titleOf(client.get(String(id)));
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("Picked up {name}.", { name: nameOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over && over.id !== active.id ? t("At {name}.", { name: nameOf(over.id) }) : undefined,
    onDragEnd: ({ active }) => t("Dropped {name}.", { name: nameOf(active.id) }),
    onDragCancel: ({ active }) => t("{name} is back in its place.", { name: nameOf(active.id) }),
  };
  return {
    announcements,
    screenReaderInstructions: {
      draggable: t("Press space to pick it up, the arrows to move it, and space again to drop it."),
    },
  };
}
