import type { Moment } from "@unite/contracts";
import { useMemo, useSyncExternalStore } from "react";

/** The day on this device, not in Greenwich. */
export function dayOf(moment: Date | string): string {
  const at = new Date(moment);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export const today = () => dayOf(new Date());

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 60_000);
  return () => clearInterval(timer);
}

/** Stays right when the app is open over midnight. */
export const useToday = () => useSyncExternalStore(subscribe, today);

/** The moment somebody is looking, for whatever does not come from a component. */
export const now = (): Moment => ({ time: Date.now(), today: today() });

const minute = () => Math.floor(Date.now() / 60_000);

/** The same, and up to date while the app is open. */
export function useNow(): Moment {
  const current = useSyncExternalStore(subscribe, minute);
  return useMemo(
    () => ({ time: current * 60_000, today: dayOf(new Date(current * 60_000)) }),
    [current],
  );
}
