import { type TouchEvent, useRef, useState } from "react";
import { feelPress } from "@/lib/app";
import { holdClicks } from "./use-drag";

/** From here on, letting go does it. */
const ENOUGH_PX = 88;
/** Whoever has moved less has not decided yet where to. */
const SLIP_PX = 10;
/** Whoever rests longer wants to drag, see `HoldSensor`. */
const REST_MS = 200;

interface Swipe {
  x: number;
  y: number;
  at: number;
  isSideways?: boolean;
  isEnough?: boolean;
  letClicks?: () => void;
}

/**
 * A finger that pulls a row to the left does what is most common with it. There is always another way, such as a button or the
 * menu, because nobody can see this one.
 */
export function useSwipe(run: (() => void) | undefined) {
  const swipe = useRef<Swipe>(undefined);
  const [pulled, setPulled] = useState(0);

  function onTouchStart({ touches, timeStamp }: TouchEvent) {
    const touch = touches[0];
    if (!run || !touch || touches.length > 1) return;
    swipe.current = { x: touch.clientX, y: touch.clientY, at: timeStamp };
  }

  function onTouchMove({ touches, timeStamp }: TouchEvent) {
    const touch = touches[0];
    const current = swipe.current;
    if (!touch || !current) return;
    const x = touch.clientX - current.x;
    const y = touch.clientY - current.y;
    if (!current.isSideways) {
      if (Math.max(Math.abs(x), Math.abs(y)) <= SLIP_PX) return;
      if (x > 0 || Math.abs(x) < Math.abs(y) * 1.5 || timeStamp - current.at > REST_MS) {
        swipe.current = undefined;
        return;
      }
      current.isSideways = true;
      current.letClicks = holdClicks();
    }
    const isEnough = x < -ENOUGH_PX;
    if (isEnough !== Boolean(current.isEnough)) feelPress();
    current.isEnough = isEnough;
    setPulled(Math.min(0, x));
  }

  function finish(isDone: boolean) {
    const current = swipe.current;
    swipe.current = undefined;
    if (!current?.isSideways) return;
    current.letClicks?.();
    setPulled(0);
    if (isDone && current.isEnough) run?.();
  }

  return {
    pulled,
    isEnough: pulled < -ENOUGH_PX,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: () => finish(true),
      onTouchCancel: () => finish(false),
    },
  };
}
