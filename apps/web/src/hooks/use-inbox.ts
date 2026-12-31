import { type EntityDataByType, isNewsUnread, linksOf } from "@unite/contracts";
import { t } from "@/lib/i18n";
import { hrefOfPlace, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { useSync } from "./use-sync";

const reasons: Record<EntityDataByType["notification"]["reason"], string> = {
  mentioned: t("mentioned you in"),
  assigned: t("assigned you to"),
  commented: t("commented on"),
  failed: t("Your agent could not finish:"),
};

/** Of these, only one's own agent tells. It is in the words already. */
const fromAgent = new Set(["failed"]);

/** What a record belongs to, for whoever does not know it by its name. The first one there is counts. */
const wholes = ["parentId", "projectId", "aboutId", "companyId", "targetId"];

/** What this person has not dealt with yet, newest first, and what they have. */
export function useInbox() {
  const client = useSync();
  const own = rememberedActor()?.id;
  const all = client
    .list("notification")
    .filter(({ data }) => data.recipientId === own)
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .flatMap((notification) => {
      const { data } = notification;
      const about = client.get(data.aboutId);
      if (!about) return [];
      const comment = linksOf(notification).find(({ field }) => field === "commentId");
      const links = linksOf(about);
      const whole = wholes.flatMap((name) => links.find(({ field }) => field === name) ?? [])[0];
      return [
        {
          id: notification.id,
          isDone: data.done,
          isUnread: isNewsUnread(notification),
          by: fromAgent.has(data.reason)
            ? undefined
            : client.actors.find(({ id }) => id === data.byId),
          reason: reasons[data.reason],
          title: titleOf(about) || t("a conversation"),
          href: hrefOfPlace(client, client.get(data.commentId ?? "") ?? about),
          whole: whole && client.get(whole.id),
          text: comment ? titleOf(client.get(comment.id)) : "",
          at: notification.updatedAt,
        },
      ];
    });
  return {
    items: all.filter(({ isDone }) => !isDone),
    finished: all.filter(({ isDone }) => isDone),
    /** Opening something is not dealing with it: it stays until somebody says so. */
    read: ({ id, at, isUnread }: (typeof all)[number]) => {
      if (isUnread) void client.update("notification", id, { readAt: at });
    },
    done: (ids: string[], done = true) => {
      for (const id of ids) void client.update("notification", id, { done });
    },
  };
}
