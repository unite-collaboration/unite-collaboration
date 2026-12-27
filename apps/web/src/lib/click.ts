import type { MouseEvent, TouchEvent } from "react";

const CONTROLS =
  "a, button, input, textarea, select, label, [role='button'], [role='combobox'], [contenteditable]";

/**
 * Whether a click was meant for the row or card as a whole: not for something in it that does something itself, nor for
 * a menu that opens out of it, and not to select some of its text.
 */
function isForAll({ target, currentTarget, defaultPrevented }: MouseEvent<HTMLElement>) {
  const element = target as Element;
  if (defaultPrevented || !currentTarget.contains(element)) return false;
  const control = element.closest(CONTROLS);
  if (control && currentTarget.contains(control)) return false;
  return !getSelection()?.toString();
}

/** As if the first link in it had been clicked, with the same keys held. */
function follow(event: MouseEvent<HTMLElement>, inNewTab: boolean) {
  const { currentTarget, metaKey, ctrlKey, shiftKey, altKey } = event;
  const keys = { metaKey, ctrlKey, shiftKey, altKey, ...(inNewTab && newTab()) };
  const link = currentTarget.querySelector("a[href]");
  link?.dispatchEvent(
    new globalThis.MouseEvent("click", { bubbles: true, cancelable: true, ...keys }),
  );
}

const newTab = () =>
  /Mac|iPhone|iPad/.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };

/**
 * Lets all of a row open what its link leads to, without links inside of links. The link stays the one thing for the
 * keyboard and for whoever cannot see it. A link that is only stretched over a row of a table covers the whole table
 * in some versions of Safari, because a row cannot hold it there.
 */
export const opensLink = {
  onClick: (event: MouseEvent<HTMLElement>) => {
    if (isForAll(event)) follow(event, false);
  },
  // The middle button opens a tab of its own instead of scrolling.
  onMouseDown: (event: MouseEvent<HTMLElement>) => {
    if (event.button === 1 && isForAll(event)) event.preventDefault();
  },
  onAuxClick: (event: MouseEvent<HTMLElement>) => {
    if (event.button === 1 && isForAll(event)) follow(event, true);
  },
};

/** Longer than that opens the menu, and further than that scrolls. */
const TAP = { ms: 400, px: 10 };
let tap: { link: HTMLElement; at: number; x: number; y: number } | undefined;

/**
 * Around a text that can be written in: a finger opens a record named there with one tap. Without it, iOS takes the first one for
 * the text, to put the cursor there and to show the keyboard, and only the second one reaches the link.
 */
export const opensRecordsAtOnce = {
  onTouchStartCapture: ({ target, touches, timeStamp }: TouchEvent) => {
    const link = (target as Element).closest<HTMLElement>("a.mention");
    const touch = touches[0];
    tap =
      link && touch && touches.length === 1
        ? { link, at: timeStamp, x: touch.clientX, y: touch.clientY }
        : undefined;
  },
  onTouchEndCapture: (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    const begun = tap;
    tap = undefined;
    if (!begun || !touch || event.timeStamp - begun.at > TAP.ms) return;
    if (Math.hypot(touch.clientX - begun.x, touch.clientY - begun.y) > TAP.px) return;
    // Neither the text nor a click after it hears of this one.
    event.preventDefault();
    event.stopPropagation();
    begun.link.click();
  },
};
