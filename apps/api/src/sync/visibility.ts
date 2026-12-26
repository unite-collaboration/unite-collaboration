import type { Actor, EntityData, EntityType } from "@unite/contracts";
import { linksOf } from "@unite/contracts";
import { and, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database, Transaction } from "../database/database.js";
import { actor, entity, participant, withdrawn } from "../database/schema.js";
import { nextSeq } from "./feed.js";

/*
 * Who can see what. This file is the only place that decides it, and everything that reads or writes
 * asks here: devices, agents, search, files, history and presence.
 *
 * Every entity has an audience that is settled when it is created. Without one, it is for everybody.
 * Otherwise it is for whoever takes part in that conversation, or for that one person. What hangs on
 * something private, such as a file in a chat, has the same audience.
 */

/** Agents see what the person they work for sees. */
const personOf = ({ id, ownerId }: Actor) => ownerId ?? id;

const membership = alias(entity, "membership");
/** Whoever left has a participation in the trash. If all of it is there, they still belong to it. */
const takesPart = sql`("membership"."deleted_at" is null
  or "membership"."deleted_with" = "participant"."conversation_id")`;

/** A condition for queries on `entity`. */
export const isVisibleTo = (reader: Actor): SQL =>
  sql`("entity"."audience" is null or "entity"."audience" in (${reader.id}, ${personOf(reader)}) or exists (
    select from "participant" join "entity" "membership" on "membership"."id" = "participant"."id"
    where "participant"."conversation_id" = "entity"."audience"
      and "participant"."actor_id" = ${personOf(reader)}
      and ${takesPart}))`;

/** People who can see something, or null if everybody can. Their agents can as well. */
export async function viewersOf(
  tx: Database | Transaction,
  audience: string | null,
): Promise<Set<string> | null> {
  if (audience === null) return null;
  const people = await tx
    .select({ id: participant.actorId })
    .from(participant)
    .innerJoin(membership, eq(membership.id, participant.id))
    .where(and(eq(participant.conversationId, audience), takesPart));
  // For the inbox of a person, the audience is that person.
  return new Set([audience, ...people.map(({ id }) => id)]);
}

export const isAmong = (viewers: Set<string> | null, reader: Actor) =>
  viewers === null || viewers.has(reader.id) || viewers.has(personOf(reader));

/** For something new. Call it after `checkLinks`, so that nobody puts anything where they are not. */
export async function audienceOf(
  tx: Transaction,
  type: EntityType,
  id: string,
  data: EntityData,
  author: Actor,
): Promise<string | null> {
  if (type === "conversation") return id;
  if (type === "view") return personOf(author);
  if ("recipientId" in data) return data.recipientId;
  const wholes = linksOf({ type, data }).filter(({ kind }) => kind !== "link");
  if (!wholes.length) return null;
  const [found] = await tx
    .select({ audience: entity.audience })
    .from(entity)
    .where(
      and(
        inArray(
          entity.id,
          wholes.map((whole) => whole.id),
        ),
        isNotNull(entity.audience),
      ),
    )
    .limit(1);
  return found?.audience ?? null;
}

/** Sends everything in a conversation to somebody who just joined. */
export async function admit(tx: Transaction, conversationId: string, person: string) {
  await tx
    .delete(withdrawn)
    .where(and(eq(withdrawn.conversationId, conversationId), eq(withdrawn.actorId, person)));
  await tx.update(entity).set({ seq: nextSeq }).where(eq(entity.audience, conversationId));
}

/** Takes everything in a conversation off the devices of somebody who is no longer part of it. */
export async function withdraw(tx: Transaction, conversationId: string, person: string) {
  await tx
    .insert(withdrawn)
    .values({ conversationId, actorId: person, seq: nextSeq })
    .onConflictDoUpdate({
      target: [withdrawn.conversationId, withdrawn.actorId],
      set: { seq: nextSeq },
    });
}

/** What disappeared for somebody in this part of the feed, because they left. */
export async function withdrawnFrom(tx: Transaction, reader: Actor, from: number, end: number) {
  const rows = await tx
    .select({ id: entity.id })
    .from(withdrawn)
    .innerJoin(entity, eq(entity.audience, withdrawn.conversationId))
    .where(
      and(
        eq(withdrawn.actorId, personOf(reader)),
        sql`${withdrawn.seq} > ${from} and ${withdrawn.seq} <= ${end}`,
      ),
    );
  return rows.map(({ id }) => id);
}

/** Whoever does something through an agent does it themselves, where it matters who it is. */
export async function personBehind(tx: Transaction, actorId: string): Promise<string> {
  const [found] = await tx.select().from(actor).where(eq(actor.id, actorId));
  return found?.ownerId ?? actorId;
}
