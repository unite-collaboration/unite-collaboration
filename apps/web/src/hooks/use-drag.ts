import {
  type Announcements,
  KeyboardSensor,
  MouseSensor,
  type SensorInstance,
  type SensorProps,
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

/** Whoever moves sooner wants to scroll. */
const HOLD_MS = 200;
/** How far a finger may slip and still rest. The same as for the menu. */
const SLIP_PX = 10;
const MENU = '[data-slot="context-menu-content"]';

const pointOf = ({ touches: [touch] }: TouchEvent) =>
  touch && { x: touch.clientX, y: touch.clientY };

/**
 * A finger that rests for a moment and then moves drags. If it goes on resting, the menu of the record opens, see
 * `RecordMenuArea`, and if it lets go before that, it was a tap. So nothing is picked up before the finger moves.
 */
class HoldSensor implements SensorInstance {
  static activators = [
    {
      eventName: "onTouchStart" as const,
      handler: ({ nativeEvent }: { nativeEvent: TouchEvent }) => nativeEvent.touches.length === 1,
    },
  ];
  /** Safari only lets a finger drag if something has listened from the start. */
  static setup() {
    const nothing = () => {};
    addEventListener("touchmove", nothing, { passive: false });
    return () => removeEventListener("touchmove", nothing);
  }

  autoScrollEnabled = true;
  private isDragging = false;
  private readonly start;
  private readonly listening = new AbortController();

  constructor(private readonly props: SensorProps<object>) {
    const event = props.event as TouchEvent;
    this.start = pointOf(event) ?? { x: 0, y: 0 };
    const { signal } = this.listening;
    // They keep going to where the finger came down, also when that is no longer on the page.
    const target = event.target ?? document;
    target.addEventListener("touchmove", (each) => this.move(each as TouchEvent), {
      passive: false,
      signal,
    });
    target.addEventListener("touchend", () => this.stop(props.onEnd), { signal });
    target.addEventListener("touchcancel", () => this.stop(props.onCancel), { signal });
    addEventListener("resize", () => this.stop(props.onCancel), { signal });
    document.addEventListener("visibilitychange", () => this.stop(props.onCancel), { signal });
  }

  private move(event: TouchEvent) {
    const point = pointOf(event);
    if (!point) return;
    if (!this.isDragging) {
      const isResting =
        Math.max(Math.abs(point.x - this.start.x), Math.abs(point.y - this.start.y)) <= SLIP_PX;
      const hasHeld = event.timeStamp - this.props.event.timeStamp >= HOLD_MS;
      // When it happened, not when a busy page hears of it. From here on, the browser must not start to scroll.
      if (hasHeld && event.cancelable) event.preventDefault();
      if (isResting) return;
      if (!hasHeld || event.touches.length > 1 || document.querySelector(MENU)) {
        return this.stop(this.props.onCancel);
      }
      this.isDragging = true;
      this.props.onStart(this.start);
    }
    if (event.cancelable) event.preventDefault();
    this.props.onMove(point);
  }

  private stop(tell: () => void) {
    this.listening.abort();
    if (!this.isDragging) this.props.onAbort(this.props.active);
    tell();
  }
}

/**
 * The ways to drag something: with the mouse, with a finger that rests for a moment, so that scrolling
 * still works, and with the space bar and the arrows. Enter stays free, because it opens links.
 */
export function useDragSensors(coordinateGetter: Coordinates = sortableKeyboardCoordinates) {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(HoldSensor, {}),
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
