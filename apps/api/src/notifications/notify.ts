import { randomUUID } from "node:crypto";
import type { EntityData, EntityDataByType, EntityType } from "@unite/contracts";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { actor, comment, entity, notification } from "../database/schema.js";
import { readData } from "../sync/entity-tables.js";
import { nextSeq } from "../sync/feed.js";
import { insertEntity } from "../sync/insert.js";
import { viewersOf } from "../sync/visibility.js";
import { noteAlert, noteMessage } from "./note-alert.js";

type News = Omit<EntityDataByType["notification"], "recipientId" | "byId" | "readAt" | "done">;

/**
 * Tells people about a change that concerns them, in the same transaction as the change. Nobody hears
 * about what they did themselves, but they do hear about what their agent did. Of a conversation, only
 * mentions are news for the inbox. Every other message goes to the devices and nowhere else: what is unread follows from `readAt`.
 */
export async function notify(
  tx: Transaction,
  actorId: string,
  type: EntityType,
  id: string,
  data: EntityData,
  before?: EntityData,
) {
  const tell = (recipients: Iterable<string | null | undefined>, news: News) =>
    tellPeople(tx, actorId, recipients, news);

  if ("mentions" in data) {
    const aboutId = "targetId" in data ? data.targetId : data.conversationId;
    const old = before && "mentions" in before ? before.mentions : [];
    const mentioned = data.mentions.map((mention) => mention.actorId);
    const added = mentioned.filter((person) => !old.some((each) => each.actorId === person));
    await tell(added, { reason: "mentioned", aboutId, commentId: id });
    if (before) return;
    if (type === "message") return noteMessage(tx, actorId, aboutId, mentioned);
    if (type !== "comment") return;
    const others = (await involvedIn(tx, aboutId)).filter((person) => !mentioned.includes(person));
    await tell(others, { reason: "commented", aboutId, commentId: id });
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

/** Whom somebody has just named in a text. */
export const notifyMentioned = (
  tx: Transaction,
  actorId: string,
  aboutId: string,
  people: string[],
) => tellPeople(tx, actorId, people, { reason: "mentioned", aboutId, commentId: null });

/**
 * About a run that could not be done. Without a Claude, it is as if it came from themselves, and
 * they still have to hear of it.
 */
export async function tellOfFailed(
  tx: Transaction,
  automationId: string,
  recipientId: string,
  byId = recipientId,
) {
  const [found] = await tx
    .select({ id: actor.id })
    .from(actor)
    .where(and(eq(actor.id, recipientId), isNull(actor.disabledAt)));
  if (!found) return;
  const news = {
    reason: "failed" as const,
    aboutId: automationId,
    commentId: null,
    recipientId,
    byId,
  };
  await deliver(tx, { ...news, readAt: null, done: false });
}

async function tellPeople(
  tx: Transaction,
  actorId: string,
  recipients: Iterable<string | null | undefined>,
  news: News,
) {
  const wanted = [...new Set(recipients)].filter((each) => typeof each === "string");
  const recipientIds = wanted.filter((each) => each !== actorId);
  if (!recipientIds.length) return;
  const people = await tx
    .select({ id: actor.id })
    .from(actor)
    .where(and(inArray(actor.id, recipientIds), isNull(actor.disabledAt)));
  const [about] = await tx.select().from(entity).where(eq(entity.id, news.aboutId));
  const viewers = await viewersOf(tx, about?.audience ?? null);
  const reached = new Set(people.map((person) => person.id));
  for (const recipientId of recipientIds) {
    // Nobody hears of a conversation they are not part of.
    if (!reached.has(recipientId) || (viewers && !viewers.has(recipientId))) continue;
    await deliver(tx, { ...news, recipientId, byId: actorId, readAt: null, done: false });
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
    const id = randomUUID();
    await insertEntity(tx, news.byId, "notification", id, news, news.recipientId);
    await noteAlert(tx, id, news);
    return;
  }
  const { byId, commentId } = news;
  if (news.reason !== "commented") {
    await tx.update(notification).set({ byId, commentId }).where(eq(notification.id, open.id));
  }
  await tx
    .update(entity)
    .set({ seq: nextSeq, updatedAt: sql`greatest(now(), ${entity.createdAt})`, updatedBy: byId })
    .where(eq(entity.id, open.id));
  await noteAlert(tx, open.id, news);
}
