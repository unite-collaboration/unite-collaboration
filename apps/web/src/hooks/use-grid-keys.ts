import { type KeyboardEvent, useState } from "react";

const steps: Record<string, [x: number, y: number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/**
 * Lets the arrow keys go through a command menu the way it looks, where entries are next to each other. By
 * itself, it only knows the next and the previous one. `isTyping` leaves left and right to the text.
 */
export function useGridKeys(isTyping: boolean) {
  const [value, onValueChange] = useState("");

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = steps[event.key];
    if (!step || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const [x, y] = step;
    if (x && isTyping) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[cmdk-item]")];
    const current = items.find((item) => item.getAttribute("aria-selected") === "true");
    if (!current) return;
    event.preventDefault();
    const from = current.getBoundingClientRect();
    const ahead = items
      .map((item) => {
        const { left, top } = item.getBoundingClientRect();
        return { item, across: Math.abs(left - from.left), along: (top - from.top) * y };
      })
      .filter(({ along }) => along > 1);
    const next = y
      ? ahead.sort((a, b) => a.along - b.along || a.across - b.across)[0]?.item
      : items[items.indexOf(current) + x];
    if (!next) return;
    onValueChange(next.getAttribute("data-value") ?? "");
    next.scrollIntoView({ block: "nearest" });
  }

  return { value, onValueChange, onKeyDown };
}
