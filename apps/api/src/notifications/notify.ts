import { randomUUID } from "node:crypto";
import {
  type Actor,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  mentionedIn,
} from "@unite/contracts";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { actor, comment, entity, notification } from "../database/schema.js";
import { readData } from "../sync/entity-tables.js";
import { nextSeq } from "../sync/feed.js";
import { insertEntity } from "../sync/insert.js";

type News = Omit<EntityDataByType["notification"], "recipientId" | "byId" | "done">;

/**
 * Tells people about a change that concerns them, in the same transaction as the change. Nobody hears
 * about what they did themselves, but they do hear about what their agent did.
 */
export async function notify(
  tx: Transaction,
  actorId: string,
  type: EntityType,
  id: string,
  data: EntityData,
  before?: EntityData,
) {
  const people = (await tx.select().from(actor).where(isNull(actor.disabledAt))).map(
    ({ id, kind, name, ownerId }): Actor => ({ id, kind, name, ownerId, disabled: false }),
  );
  const known = new Set(people.map((person) => person.id));
  const tell = async (recipients: Iterable<string | null | undefined>, news: News) => {
    for (const recipientId of new Set(recipients)) {
      if (!recipientId || recipientId === actorId || !known.has(recipientId)) continue;
      await deliver(tx, { ...news, recipientId, byId: actorId, done: false });
    }
  };

  if ("body" in data) {
    const { targetId, body } = data;
    const old = before && "body" in before ? mentionedIn(before.body, people) : [];
    const mentioned = mentionedIn(body, people)
      .map((person) => person.id)
      .filter((person) => !old.some((each) => each.id === person));
    await tell(mentioned, { reason: "mentioned", aboutId: targetId, commentId: id });
    if (before) return;
    const others = (await involvedIn(tx, targetId)).filter((person) => !mentioned.includes(person));
    await tell(others, { reason: "commented", aboutId: targetId, commentId: id });
    return;
  }
  const responsible = responsibleFor(data);
  if (
    type !== "notification" &&
    responsible &&
    responsible !== (before && responsibleFor(before))
  ) {
    await tell([responsible], { reason: "assigned", aboutId: id, commentId: null });
  }
}

function responsibleFor(data: EntityData) {
  if ("assigneeId" in data) return data.assigneeId;
  return "ownerId" in data ? data.ownerId : null;
}

/** Whoever made it, is responsible for it, or has commented on it. */
async function involvedIn(tx: Transaction, id: string): Promise<string[]> {
  const [target] = await tx.select().from(entity).where(eq(entity.id, id));
  if (!target) return [];
  const data = (await readData(tx, target.type, [id])).get(id);
  const comments = await tx
    .selectDistinct({ by: entity.createdBy })
    .from(comment)
    .innerJoin(entity, eq(entity.id, comment.id))
    .where(and(eq(comment.targetId, id), isNull(entity.deletedAt)));
  const responsible = data && responsibleFor(data);
  return [target.createdBy, ...(responsible ? [responsible] : []), ...comments.map(({ by }) => by)];
}

/** Ten comments on one record are one entry in the inbox, as long as nobody has dealt with it. */
async function deliver(tx: Transaction, news: EntityDataByType["notification"]) {
  const [open] = await tx
    .select({ id: notification.id })
    .from(notification)
    .innerJoin(entity, eq(entity.id, notification.id))
    .where(
      and(
        eq(notification.recipientId, news.recipientId),
        eq(notification.aboutId, news.aboutId),
        eq(notification.done, false),
        // A mention stays one, also if more comments follow.
        inArray(
          notification.reason,
          news.reason === "commented" ? ["commented", "mentioned"] : [news.reason],
        ),
        isNull(entity.deletedAt),
      ),
    )
    .limit(1);
  if (!open) {
    await insertEntity(tx, news.byId, "notification", randomUUID(), news);
    return;
  }
  const { byId, commentId } = news;
  if (news.reason !== "commented") {
    await tx.update(notification).set({ byId, commentId }).where(eq(notification.id, open.id));
  }
  await tx
    .update(entity)
    .set({ seq: nextSeq, updatedAt: new Date(), updatedBy: byId })
    .where(eq(entity.id, open.id));
}
