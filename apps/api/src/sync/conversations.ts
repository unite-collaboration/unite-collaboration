import { randomUUID } from "node:crypto";
import type { Actor, EntityDataByType } from "@unite/contracts";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Transaction } from "../database/database.js";
import { actor, entity, erased, notification, participant } from "../database/schema.js";
import { eraseTree, trashTree } from "./deletion.js";
import type { EntityRow } from "./entity-tables.js";
import { nextSeq } from "./feed.js";
import { insertEntity } from "./insert.js";
import { Rejection } from "./rejection.js";
import { admit, personBehind, withdraw } from "./visibility.js";

/*
 * Coming and going in conversations. Call these functions only under the write lock.
 */

const about = alias(entity, "about");

type Participation = EntityDataByType["participant"];

/** Whoever starts a conversation takes part in it, also if an agent does it for them. */
export async function open(tx: Transaction, author: Actor, conversationId: string) {
  const data = { conversationId, actorId: author.ownerId ?? author.id, readAt: null };
  await insertEntity(tx, author.id, "participant", randomUUID(), data, conversationId);
}

/**
 * Whether somebody takes part already, for example because two people added them at the same time. In the
 * trash together with the conversation counts, because it also comes back with it.
 */
export async function isIn(
  tx: Transaction,
  { conversationId, actorId }: Participation,
  exceptId: string,
) {
  const [found] = await tx
    .select({ id: participant.id })
    .from(participant)
    .innerJoin(entity, eq(entity.id, participant.id))
    .where(
      and(
        eq(participant.conversationId, conversationId),
        eq(participant.actorId, actorId),
        ne(participant.id, exceptId),
        or(isNull(entity.deletedAt), eq(entity.deletedWith, conversationId)),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/** Checks a new participation. Returns false if there is nothing to add. Then its id is given up. */
export async function mayJoin(tx: Transaction, id: string, data: Participation) {
  const [person] = await tx.select().from(actor).where(eq(actor.id, data.actorId));
  if (!person) throw new Rejection("This member does not exist");
  if (person.ownerId) throw new Rejection("An agent takes part through the person it works for");
  if (!(await isIn(tx, data, id))) return true;
  await tx.insert(erased).values({ id, seq: nextSeq }).onConflictDoNothing();
  return false;
}

export const joined = (tx: Transaction, { conversationId, actorId }: Participation) =>
  admit(tx, conversationId, actorId);

/** After a participation went into the trash on its own. */
export async function left(tx: Transaction, { conversationId, actorId }: Participation) {
  await withdraw(tx, conversationId, actorId);
  // What their inbox says about it, or about anything in it, leads nowhere now.
  const news = await tx
    .select({ entity })
    .from(notification)
    .innerJoin(entity, eq(entity.id, notification.id))
    .innerJoin(about, eq(about.id, notification.aboutId))
    .where(and(eq(about.audience, conversationId), eq(notification.recipientId, actorId)));
  for (const { entity } of news) await eraseTree(tx, entity);

  const [other] = await tx
    .select({ id: participant.id })
    .from(participant)
    .innerJoin(entity, eq(entity.id, participant.id))
    .where(and(eq(participant.conversationId, conversationId), isNull(entity.deletedAt)))
    .limit(1);
  if (other) return;
  // Nobody can see it any more, so it goes the way of everything in the trash.
  await trashTree(tx, conversationId);
  await tx
    .update(entity)
    .set({ deletedAt: new Date(), seq: nextSeq })
    .where(and(eq(entity.id, conversationId), isNull(entity.deletedAt)));
}

/** How far somebody has read is up to them. */
export async function checkReader(tx: Transaction, actorId: string, data: Participation) {
  if ((await personBehind(tx, actorId)) !== data.actorId) {
    throw new Rejection("Only they know what they have read");
  }
}

/** Nobody puts words into the mouth of others. */
export async function checkAuthor(tx: Transaction, actorId: string, message: EntityRow) {
  if ((await personBehind(tx, actorId)) !== (await personBehind(tx, message.createdBy))) {
    throw new Rejection("Only whoever wrote a message can change it");
  }
}
