import { useCallback, useSyncExternalStore } from "react";
import { locale, t } from "@/lib/i18n";

const steps = [
  { unit: "week", seconds: 604_800 },
  { unit: "day", seconds: 86_400 },
  { unit: "hour", seconds: 3_600 },
  { unit: "minute", seconds: 60 },
] as const;

/** After this, the day says more than how many weeks have passed. */
const MAX_WEEKS = 4;

const words = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

/** How long something has been, the way people say it: "5 hours ago", "yesterday". */
export function ago(at: string): string {
  const seconds = Math.max(0, (Date.now() - Date.parse(at)) / 1_000);
  const step = steps.find((each) => seconds >= each.seconds);
  if (!step) return t("just now");
  const count = Math.floor(seconds / step.seconds);
  if (step.unit === "week" && count >= MAX_WEEKS) {
    return new Date(at).toLocaleDateString(locale, { dateStyle: "medium" });
  }
  return words.format(-count, step.unit);
}

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 60_000);
  return () => clearInterval(timer);
}

/** Stays right while it is on screen. */
export const useAgo = (at: string) =>
  useSyncExternalStore(
    subscribe,
    useCallback(() => ago(at), [at]),
  );
