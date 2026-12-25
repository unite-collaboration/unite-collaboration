import type { PlaceName } from "@/lib/navigation";
import { useConversations } from "./use-conversations";
import { useInbox } from "./use-inbox";

/** How much is new somewhere. */
export const useNews = (): Partial<Record<PlaceName, number>> => ({
  inbox: useInbox().items.length,
  messages: useConversations().reduce((sum, { unread }) => sum + unread, 0),
});
