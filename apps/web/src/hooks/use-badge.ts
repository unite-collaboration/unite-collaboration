import { useEffect } from "react";
import { showBadge } from "@/lib/push";
import { useInbox } from "./use-inbox";

/** How much is open in the inbox, on the icon of the app. */
export function useBadge() {
  const { length } = useInbox().items;
  useEffect(() => showBadge(length), [length]);
}
