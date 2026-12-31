import type { EntityDataByType } from "@unite/contracts";
import { and, eq, isNull, notInArray, sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { alert, entity, messageAlert, participant } from "../database/schema.js";

/** Whoever looks at the conversation has read a message by then, and hears nothing of it. */
export const READING_MS = 3_000;
/** How long somebody has to open something before it also comes as an email. */
const EMAIL_AFTER_MINUTES = 60;

export type News = Pick<EntityDataByType["notification"], "reason" | "byId" | "commentId">;

/**
 * Remembers, together with an entry in an inbox, that it has to be sent. If there is more news about an
 * open entry, it is pushed again, but the email does not wait any longer for that.
 */
export async function noteAlert(
  tx: Transaction,
  notificationId: string,
  { reason, byId, commentId }: News,
) {
  const news = { reason, byId, commentId };
  const emailAt = sql`now() + ${EMAIL_AFTER_MINUTES} * interval '1 minute'`;
  await tx
    .insert(alert)
    .values({ notificationId, ...news, pushAt: sql`now()`, emailAt })
    .onConflictDoUpdate({
      target: alert.notificationId,
      set: {
        ...news,
        pushAt: sql`now()`,
        attempts: 0,
        reached: [],
        emailAt: sql`coalesce(${alert.emailAt}, ${emailAt})`,
      },
    });
}

/**
 * Remembers that a new message has to be pushed to everybody else who takes part. What it says is looked up when it is sent, so
 * that several in a row are one. `exceptIds` hear of it through their inbox.
 */
export async function noteMessage(
  tx: Transaction,
  authorId: string,
  conversationId: string,
  exceptIds: string[],
) {
  const others = await tx
    .select({ participantId: participant.id })
    .from(participant)
    .innerJoin(entity, eq(entity.id, participant.id))
    .where(
      and(
        eq(participant.conversationId, conversationId),
        notInArray(participant.actorId, [authorId, ...exceptIds]),
        isNull(entity.deletedAt),
      ),
    );
  if (!others.length) return;
  const pushAt = sql`now() + ${READING_MS} * interval '1 millisecond'`;
  await tx
    .insert(messageAlert)
    .values(others.map((other) => ({ ...other, pushAt })))
    .onConflictDoUpdate({
      target: messageAlert.participantId,
      set: {
        // One that is still waiting does not wait any longer, or a lively conversation would never be heard of.
        pushAt: sql`case when ${messageAlert.attempts} = 0 then coalesce(${messageAlert.pushAt}, ${pushAt}) else ${pushAt} end`,
        attempts: 0,
        reached: [],
      },
    });
}
