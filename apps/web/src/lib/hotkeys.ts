import type { Hotkey } from "./recorder";

/** What a Mac calls the keys, by where they are and not by the letter on them. */
const codes: Record<string, number> = {
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
  KeyF: 3,
  KeyH: 4,
  KeyG: 5,
  KeyZ: 6,
  KeyX: 7,
  KeyC: 8,
  KeyV: 9,
  KeyB: 11,
  KeyQ: 12,
  KeyW: 13,
  KeyE: 14,
  KeyR: 15,
  KeyY: 16,
  KeyT: 17,
  Digit1: 18,
  Digit2: 19,
  Digit3: 20,
  Digit4: 21,
  Digit6: 22,
  Digit5: 23,
  Digit9: 25,
  Digit7: 26,
  Digit8: 28,
  Digit0: 29,
  KeyO: 31,
  KeyU: 32,
  KeyI: 34,
  KeyP: 35,
  KeyL: 37,
  KeyJ: 38,
  KeyK: 40,
  KeyN: 45,
  KeyM: 46,
  Space: 49,
  F1: 122,
  F2: 120,
  F3: 99,
  F4: 118,
  F5: 96,
  F6: 97,
  F7: 98,
  F8: 100,
  F9: 101,
  F10: 109,
  F11: 103,
  F12: 111,
  F13: 105,
  F14: 107,
  F15: 113,
  F16: 106,
  F17: 64,
  F18: 79,
  F19: 80,
  F20: 90,
};

/** The key with the globe. A page never hears of it, so it cannot be pressed to choose it. */
export const globe: Hotkey = { code: 63, alt: false, ctrl: false, meta: false, shift: false };

const nameOfKey = (code: number) => {
  if (code === globe.code) return "🌐\uFE0E";
  const key = Object.keys(codes).find((each) => codes[each] === code) ?? "?";
  return key === "Space" ? "␣" : key.replace(/^(Key|Digit)/, "");
};

/** As a Mac writes it: ⌃⌥D. */
export const nameOfHotkey = ({ code, alt, ctrl, meta, shift }: Hotkey) =>
  `${ctrl ? "⌃" : ""}${alt ? "⌥" : ""}${shift ? "⇧" : ""}${meta ? "⌘" : ""}${nameOfKey(code)}`;

/**
 * What somebody has pressed. `undefined` for a key that has to stay what it is: a letter needs ⌃, ⌥ or ⌘ with it.
 */
export function hotkeyOf(
  event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
): Hotkey | undefined {
  const code = codes[event.code];
  const isAlone = !(event.altKey || event.ctrlKey || event.metaKey);
  if (code === undefined || (isAlone && !/^F\d/.test(event.code))) return undefined;
  return {
    code,
    alt: event.altKey,
    ctrl: event.ctrlKey,
    meta: event.metaKey,
    shift: event.shiftKey,
  };
}
