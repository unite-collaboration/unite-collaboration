import { useSyncExternalStore } from "react";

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
