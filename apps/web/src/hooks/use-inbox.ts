import { type EntityDataByType, linksOf } from "@unite/contracts";
import { t } from "@/lib/i18n";
import { hrefOfPlace, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { useSync } from "./use-sync";

const reasons: Record<EntityDataByType["notification"]["reason"], string> = {
  mentioned: t("mentioned you in"),
  assigned: t("assigned you to"),
  commented: t("commented on"),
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
          title: titleOf(about) || t("a conversation"),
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
