import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import {
  type Actor,
  describeData,
  displayName,
  type EntityDataByType,
  type Language,
} from "@unite/contracts";
import { and, asc, count, eq, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Subscription } from "rxjs";
import { ActorsService } from "../actors/actors.service.js";
import { Loop } from "../background/loop.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { account, alert, entity, notification } from "../database/schema.js";
import { letters } from "../mail/letters.js";
import { MailError, MailService } from "../mail/mail.service.js";
import { PushService } from "../push/push.service.js";
import { readData } from "../sync/entity-tables.js";
import { SyncService } from "../sync/sync.service.js";
import { isAmong, viewersOf } from "../sync/visibility.js";
import type { News } from "./note-alert.js";

const PAUSE_MS = 10_000;
const MAX_PUSH_ATTEMPTS = 5;
const MAIL_RETRY_MINUTES = 10;
/** After that, an email would only confuse. */
const MAX_AGE_DAYS = 3;
const MAX_TEXT = 200;
/** More are only counted in an email. */
const MAX_IN_EMAIL = 10;

type Reason = EntityDataByType["notification"]["reason"];
const phrases: Record<Language, Record<Reason, (name: string) => string>> = {
  en: {
    mentioned: (name) => `${name} mentioned you`,
    assigned: (name) => `${name} assigned you`,
    commented: (name) => `${name} commented`,
    failed: () => "An automation did not finish",
  },
  de: {
    mentioned: (name) => `${name} hat dich erwähnt`,
    assigned: (name) => `${name} hat dir etwas zugewiesen`,
    commented: (name) => `${name} hat kommentiert`,
    failed: () => "Eine Automatisierung ist nicht fertig geworden",
  },
};
const words = {
  en: { somebody: "Somebody", conversation: "a conversation" },
  de: { somebody: "Jemand", conversation: "eine Unterhaltung" },
} satisfies Record<Language, unknown>;

/** Sends what is new in the inbox of people: at once to their devices, later by email if they did not look. */
@Injectable()
export class AlertsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly loop = new Loop("Sending alerts", () => this.next(), PAUSE_MS);
  private subscription: Subscription | undefined;

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly push: PushService,
    private readonly mail: MailService,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    this.subscription = this.sync.changes.subscribe(this.loop.wake);
    this.loop.wake();
  }

  async onApplicationShutdown() {
    this.subscription?.unsubscribe();
    await this.loop.stop();
  }

  private async next(): Promise<boolean> {
    const pushed = await this.pushNext();
    return (await this.emailNext()) || pushed;
  }

  private async pushNext(): Promise<boolean> {
    // The next attempt is set before this one, so that one that goes wrong is never repeated at once.
    // If there is more news meanwhile, that sets the time anew, and nothing below touches it.
    const [due] = await this.db
      .update(alert)
      .set({
        attempts: sql`${alert.attempts} + 1`,
        pushAt: sql`now() + power(4, ${alert.attempts}) * interval '15 seconds'`,
      })
      .where(
        eq(
          alert.notificationId,
          sql`(${this.db
            .select({ id: alert.notificationId })
            .from(alert)
            .where(lte(alert.pushAt, sql`now()`))
            .orderBy(asc(alert.pushAt))
            .limit(1)})`,
        ),
      )
      .returning({
        id: alert.notificationId,
        attempts: alert.attempts,
        reached: alert.reached,
        news: { reason: alert.reason, byId: alert.byId, commentId: alert.commentId },
        claim: sql<string>`${alert.pushAt}::text`,
      });
    if (!due) return false;
    const [news] = await this.describe([due.id], due.news);
    let result = { reached: [] as string[], complete: true };
    if (news) {
      const { recipientId, title, text, language } = news;
      const message = {
        id: due.id,
        title,
        text,
        language,
        badge: await this.countOpen(recipientId),
      };
      result = await this.push.send(recipientId, message, due.reached);
    }
    const isOver = result.complete || due.attempts >= MAX_PUSH_ATTEMPTS;
    await this.db
      .update(alert)
      .set({ reached: [...due.reached, ...result.reached], ...(isOver && { pushAt: null }) })
      .where(
        and(eq(alert.notificationId, due.id), eq(alert.pushAt, sql`${due.claim}::timestamptz`)),
      );
    return true;
  }

  /** The same number as in the app. */
  private async countOpen(recipientId: string) {
    const about = alias(entity, "about");
    const [row] = await this.db
      .select({ open: count() })
      .from(notification)
      .innerJoin(entity, eq(entity.id, notification.id))
      .innerJoin(about, eq(about.id, notification.aboutId))
      .where(
        and(
          eq(notification.recipientId, recipientId),
          eq(notification.done, false),
          isNull(entity.deletedAt),
          isNull(about.deletedAt),
        ),
      );
    return row?.open ?? 0;
  }

  /** One email per person with everything that is still open, so that nobody gets ten. */
  private async emailNext(): Promise<boolean> {
    const [due] = await this.db
      .select({ recipientId: notification.recipientId })
      .from(alert)
      .innerJoin(notification, eq(notification.id, alert.notificationId))
      .where(lte(alert.emailAt, sql`now()`))
      .orderBy(asc(alert.emailAt))
      .limit(1);
    if (!due) return false;
    const { recipientId } = due;
    const waiting = await this.db
      .select({
        id: alert.notificationId,
        isOld: sql<boolean>`${entity.updatedAt} < now() - ${MAX_AGE_DAYS} * interval '1 day'`,
      })
      .from(alert)
      .innerJoin(notification, eq(notification.id, alert.notificationId))
      .innerJoin(entity, eq(entity.id, notification.id))
      .where(and(eq(notification.recipientId, recipientId), isNotNull(alert.emailAt)));
    const ids = waiting.map(({ id }) => id);
    const [to] = await this.db.select().from(account).where(eq(account.actorId, recipientId));
    const news =
      to?.emailAlerts && this.mail.enabled
        ? await this.describe(waiting.filter(({ isOld }) => !isOld).map(({ id }) => id))
        : [];
    try {
      if (to && news.length) {
        const lines = news.slice(0, MAX_IN_EMAIL);
        await this.mail.send(
          to.email,
          letters(to.language).news(
            news[0]?.recipientName ?? "",
            lines,
            news.length - lines.length,
          ),
        );
      }
    } catch (error) {
      if (!(error instanceof MailError)) throw error;
      const emailAt = sql`now() + ${MAIL_RETRY_MINUTES} * interval '1 minute'`;
      await this.db.update(alert).set({ emailAt }).where(inArray(alert.notificationId, ids));
      return true;
    }
    await this.db.update(alert).set({ emailAt: null }).where(inArray(alert.notificationId, ids));
    return true;
  }

  /** What there is to say. Without what was opened, deleted or taken away meanwhile. */
  private async describe(ids: string[], newest?: News) {
    if (!ids.length) return [];
    const rows = await this.db
      .select({ notification })
      .from(notification)
      .innerJoin(entity, eq(entity.id, notification.id))
      .where(
        and(
          inArray(notification.id, ids),
          eq(notification.done, false),
          // Devices know the time only to the millisecond.
          or(
            isNull(notification.readAt),
            lt(notification.readAt, sql`date_trunc('milliseconds', ${entity.updatedAt})`),
          ),
          isNull(entity.deletedAt),
        ),
      )
      .orderBy(asc(entity.updatedAt));
    if (!rows.length) return [];
    const actors = await this.actors.list();
    const accounts = await this.db
      .select({ actorId: account.actorId, language: account.language })
      .from(account);
    const languageOf = new Map(accounts.map(({ actorId, language }) => [actorId, language]));
    return this.db.transaction(async (tx) => {
      const news = [];
      for (const { notification: entry } of rows) {
        const recipient = actors.find(({ id }) => id === entry.recipientId);
        // Nobody gets an email from a place they have never been to.
        if (!recipient || recipient.disabled || recipient.invited) continue;
        const about = await readVisible(tx, entry.aboutId, recipient);
        if (!about) continue;
        const { reason, byId, commentId } = newest ?? entry;
        const said = commentId && (await readVisible(tx, commentId, recipient));
        const by = actors.find(({ id }) => id === byId);
        const language = languageOf.get(recipient.id) ?? "en";
        const name = by ? displayName(by, actors, language) : words[language].somebody;
        const isPrivate = about.row.audience !== null;
        const subject = isPrivate ? words[language].conversation : describeData(about.data).title;
        news.push({
          id: entry.id,
          recipientId: recipient.id,
          recipientName: recipient.name,
          language,
          title: phrases[language][reason](name),
          text: [subject, said && describeData(said.data).text]
            .filter(Boolean)
            .join(": ")
            .slice(0, MAX_TEXT),
          subject,
        });
      }
      return news;
    });
  }
}

async function readVisible(tx: Transaction, id: string, reader: Actor) {
  const [row] = await tx
    .select()
    .from(entity)
    .where(and(eq(entity.id, id), isNull(entity.deletedAt)));
  if (!row || !isAmong(await viewersOf(tx, row.audience), reader)) return undefined;
  const data = (await readData(tx, row.type, [id])).get(id);
  return data && { row, data };
}
