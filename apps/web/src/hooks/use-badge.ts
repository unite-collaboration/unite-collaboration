import { useEffect } from "react";
import { showBadge } from "@/lib/push";
import { useNews } from "./use-news";

/** How much is open in the inbox and unread in messages, on the icon of the app. */
export function useBadge() {
  const { inbox = 0, messages = 0 } = useNews();
  const count = inbox + messages;
  useEffect(() => showBadge(count), [count]);
}
