/**
 * Writing in what is over the page, with the keyboard of a phone or a tablet. iOS lays it over the page and moves the whole page to
 * show a field, everywhere else the page gets smaller. Either way, a window stays where it is, makes room for the keyboard with
 * `--keyboard` (see `index.css`), and scrolls no further than it takes to see the cursor.
 */

const WINDOWS = ["drawer-popup", "sheet-content", "dialog-content", "alert-dialog-content"]
  .map((slot) => `[data-slot="${slot}"]`)
  .join();
const TEXT_TYPES = new Set(["email", "number", "password", "search", "tel", "text", "url"]);
/** Less than that is a bar of the browser. */
const LEAST = 100;
/** Between the cursor and the edge, so that people see what is around it. */
const AIR = 24;
/** Further than that, a finger scrolls. */
const SLIP_PX = 10;
/** Longer than that, a finger wants to select something. */
const TAP_MS = 400;

/** How much of the page is behind the keyboard, in pixels. */
export function keyboardHeight() {
  const { height = innerHeight, scale = 1, offsetTop = 0 } = visualViewport ?? {};
  if (scale !== 1 || innerHeight - height <= LEAST) return 0;
  return Math.max(0, Math.round(innerHeight - height - offsetTop));
}

const isOpen = () => innerHeight - (visualViewport?.height ?? innerHeight) > LEAST;

/** The field something belongs to that opens the keyboard: a line, a longer text or a whole editor. */
function fieldOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  if (target.isContentEditable) {
    let host = target;
    while (host.parentElement?.isContentEditable) host = host.parentElement;
    return host;
  }
  const isText =
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && TEXT_TYPES.has(target.type));
  return isText && !target.disabled && !target.readOnly ? target : null;
}

/** The field somebody is writing in, if it is over the page. */
function fieldInWindow() {
  const field = fieldOf(document.activeElement);
  return field?.closest(WINDOWS) ? field : null;
}

/** Where the next letter goes. An empty line has no text to measure, so its element is measured instead. */
function cursorIn(field: HTMLElement): DOMRect {
  const selection = field.isContentEditable ? getSelection() : null;
  if (!selection?.focusNode || !field.contains(selection.focusNode)) {
    return field.getBoundingClientRect();
  }
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  const [rect] = range.getClientRects();
  if (rect?.height) return rect;
  const { focusNode } = selection;
  const element = focusNode instanceof Element ? focusNode : focusNode.parentElement;
  return (element ?? field).getBoundingClientRect();
}

function scrollerOf(field: HTMLElement) {
  let element = field.parentElement;
  while (element && !/auto|scroll/.test(getComputedStyle(element).overflowY)) {
    element = element.matches(WINDOWS) ? null : element.parentElement;
  }
  return element;
}

/** Scrolls as little as possible, and not at all if the cursor is in sight. */
function showCursor(isSmooth: boolean) {
  const field = fieldInWindow();
  const scroller = field && scrollerOf(field);
  if (!scroller) return;
  const cursor = cursorIn(field);
  const box = scroller.getBoundingClientRect();
  const tools = document.querySelector(".bn-mobile-formatting-toolbar")?.getBoundingClientRect();
  const top = box.top + AIR;
  const bottom = Math.min(box.bottom, innerHeight - keyboardHeight(), tools?.top ?? innerHeight);
  // A field higher than the room there is scrolls inside by itself.
  if (cursor.height > bottom - AIR - top) return;
  const by = Math.max(0, cursor.bottom - bottom + AIR) || Math.min(0, cursor.top - top);
  if (Math.abs(by) < 1) return;
  const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollBy({ top: by, behavior: isSmooth && !isCalm ? "smooth" : "instant" });
}

/** Puts the cursor where the finger was. */
function putCursor(field: HTMLElement, { clientX, clientY }: Touch) {
  if (field.isContentEditable) {
    const range = document.caretRangeFromPoint(clientX, clientY);
    if (range && field.contains(range.startContainer)) {
      getSelection()?.collapse(range.startContainer, range.startOffset);
    }
    return;
  }
  const text = field as HTMLInputElement | HTMLTextAreaElement;
  // Some kinds, such as numbers, do not tell.
  if (text.selectionStart === null) return;
  const spot = document.caretPositionFromPoint?.(clientX, clientY);
  const at = spot?.offsetNode === text ? spot.offset : text.value.length;
  text.setSelectionRange(at, at);
}

/**
 * Gives a field the focus without iOS moving the page to it. `preventScroll` is not enough for what has been transformed, such as a
 * drawer, so the field is out of the way for as long as iOS looks where it is. Nothing is drawn meanwhile.
 */
function focusInPlace(field: HTMLElement) {
  const { opacity, transform, transition } = field.style;
  Object.assign(field.style, {
    opacity: "0",
    transform: "translateY(-2000px)",
    transition: "none",
  });
  // It has the focus, but its keyboard was put away.
  if (document.activeElement === field) field.blur();
  field.focus({ preventScroll: true });
  Object.assign(field.style, { opacity, transform, transition });
}

/** What is in a text, but does something else when it is touched. */
const ELSE = 'a, button, input, label, select, [contenteditable="false"]';

/** iOS moves the page as soon as a tap reaches a field, so the tap is taken over. */
function takeOverTaps() {
  let start: { x: number; y: number; at: number } | undefined;
  document.addEventListener(
    "touchstart",
    ({ touches: [touch, second], timeStamp }) => {
      start = touch && !second ? { x: touch.clientX, y: touch.clientY, at: timeStamp } : undefined;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    "touchend",
    (event) => {
      const [touch] = event.changedTouches;
      const field = fieldOf(event.target);
      if (!start || !touch || !field?.closest(WINDOWS)) return;
      const hasMoved =
        Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > SLIP_PX ||
        event.timeStamp - start.at > TAP_MS;
      const inside = (event.target as Element).closest(ELSE);
      const isElse = inside && inside !== field && field.contains(inside);
      const isWriting = document.activeElement === field && isOpen();
      if (hasMoved || isElse || isWriting || !event.cancelable || visualViewport?.scale !== 1) {
        return;
      }
      event.preventDefault();
      focusInPlace(field);
      putCursor(field, touch);
      // Not sent by the browser any more, and some fields open their choices with it.
      const { clientX, clientY } = touch;
      event.target?.dispatchEvent(
        new PointerEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX, clientY }),
      );
    },
    { capture: true, passive: false },
  );
}

/** For the whole app, once. */
export function followKeyboard() {
  const root = document.documentElement;
  let frame = 0;
  /** Where the page was before the keyboard came. */
  let page = 0;
  const show = (isSmooth: boolean) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => showCursor(isSmooth));
  };
  const stay = () => {
    if (!fieldInWindow() || !isOpen()) return;
    if (scrollY !== page || visualViewport?.offsetTop) {
      scrollTo({ top: page, behavior: "instant" });
    }
  };
  const measure = () => {
    stay();
    root.style.setProperty("--keyboard", `${keyboardHeight()}px`);
  };
  const resize = () => {
    measure();
    show(true);
  };
  if (CSS.supports("-webkit-touch-callout", "none")) takeOverTaps();
  visualViewport?.addEventListener("resize", resize);
  visualViewport?.addEventListener("scroll", measure);
  addEventListener("resize", resize);
  addEventListener("scroll", stay, { passive: true });
  document.addEventListener("focusin", () => {
    if (!isOpen()) page = scrollY;
    root.toggleAttribute("data-writing", !!fieldInWindow());
    if (isOpen()) show(true);
  });
  document.addEventListener("focusout", () => root.removeAttribute("data-writing"));
  // Also on a computer, but there the browser has done it by then.
  document.addEventListener("selectionchange", () => {
    if (isOpen()) show(false);
  });
}
