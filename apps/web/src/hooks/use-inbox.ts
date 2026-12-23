import { type EntityDataByType, linksOf } from "@unite/contracts";
import { hrefOfPlace, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { useSync } from "./use-sync";

const reasons: Record<EntityDataByType["notification"]["reason"], string> = {
  mentioned: "mentioned you in",
  assigned: "assigned you to",
  commented: "commented on",
};

/** What this person has not dealt with yet, newest first. */
export function useInbox() {
  const client = useSync();
  const own = rememberedActor()?.id;
  const items = client
    .list("notification")
    .filter(({ data }) => !data.done && data.recipientId === own)
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .flatMap((notification) => {
      const { data } = notification;
      const about = client.get(data.aboutId);
      if (!about) return [];
      const comment = linksOf(notification).find(({ field }) => field === "commentId");
      return [
        {
          id: notification.id,
          by: client.actors.find(({ id }) => id === data.byId),
          reason: reasons[data.reason],
          title: titleOf(about) || "a conversation",
          href: hrefOfPlace(client, client.get(data.commentId ?? "") ?? about),
          text: comment ? titleOf(client.get(comment.id)) : "",
          at: notification.updatedAt,
        },
      ];
    });
  return {
    items,
    done: (ids: string[]) => {
      for (const id of ids) void client.update("notification", id, { done: true });
    },
  };
}
