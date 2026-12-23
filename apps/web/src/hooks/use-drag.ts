import {
  type Announcements,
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
