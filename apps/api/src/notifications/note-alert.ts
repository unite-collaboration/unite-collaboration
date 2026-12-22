import type { EntityDataByType } from "@unite/contracts";
import { sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { alert } from "../database/schema.js";

/** How long somebody has to open something before it also comes as an email. */
export const EMAIL_AFTER_MINUTES = 60;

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
