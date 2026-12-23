import { useSyncExternalStore } from "react";

/** The day on this device, not in Greenwich. */
export function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 60_000);
  return () => clearInterval(timer);
}

/** Stays right when the app is open over midnight. */
export const useToday = () => useSyncExternalStore(subscribe, today);
