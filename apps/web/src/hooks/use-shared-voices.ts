import { useEffect, useSyncExternalStore } from "react";
import { sharedVoices, shareVoices, watchSharedVoices } from "@/lib/shared-voices";
import { useRecorder } from "./use-recorder";

const EVERY = 10 * 60_000;

/** Keeps the voices of this device and of everybody the same, wherever somebody is. */
export function useShareVoices() {
  const can = useRecorder()?.skills?.includes("share") ?? false;
  useEffect(() => {
    if (!can) return;
    const share = () => void shareVoices();
    share();
    const timer = setInterval(share, EVERY);
    addEventListener("online", share);
    return () => {
      clearInterval(timer);
      removeEventListener("online", share);
    };
  }, [can]);
}

/** What the server has. `undefined` without an app that shares, or before it was asked. */
export const useSharedVoices = () =>
  useSyncExternalStore(watchSharedVoices, sharedVoices, () => undefined);
