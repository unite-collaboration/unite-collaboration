import { useEffect, useState } from "react";
import { useSync } from "./use-sync";

/** Nobody has to know about what takes less time than this. */
const NOTICEABLE_MS = 1_000;
const SAVED_MS = 4_000;

/** What happens to the own changes: on the way, all there since a moment ago, or nothing to say. */
export function useSaving() {
  const { status, pendingCount } = useSync();
  const isPending = pendingCount > 0;
  const [isSlow, setIsSlow] = useState(false);
  const [isRecent, setIsRecent] = useState(false);
  useEffect(() => {
    if (isPending) setIsRecent(true);
    const timer = isPending
      ? setTimeout(() => setIsSlow(true), NOTICEABLE_MS)
      : setTimeout(() => setIsRecent(false), SAVED_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isPending]);
  const state =
    status !== "online" ? "offline" : isSlow ? "saving" : isRecent ? "saved" : undefined;
  return { state, pendingCount } as const;
}
