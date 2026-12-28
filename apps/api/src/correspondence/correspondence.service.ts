import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type Correspondence,
  type CustomerEvent,
  type CustomerMail,
  emailSchema,
  type GooglePermission,
} from "@unite/contracts";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { AccountsService } from "../accounts/accounts.service.js";
import { GoogleService, RevokedError } from "../accounts/google.service.js";
import { couldJoin } from "../accounts/members.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { account, actor, company, contact, entity } from "../database/schema.js";
import { decrypt, secretOf } from "../encryption.js";
import { isVisibleTo } from "../sync/visibility.js";
import { type FoundEvent, type FoundMail, findEvents, findMails } from "./google-data.js";

/** Long enough for somebody who goes back and forth, and short enough that nothing seems to be missing. */
const KEPT_MS = 60_000;
const MAX_KEPT = 500;
/** More do not fit into one search. */
const MAX_ADDRESSES = 20;
const MAX_MAILS = 8;
const MAX_AHEAD = 5;
const MAX_OVER = 3;

type Mailbox = Pick<
  typeof account.$inferSelect,
  "actorId" | "email" | "permissions" | "sharesCorrespondence"
> & {
  refreshToken: string;
};

/**
 * What was written and arranged with a customer, asked at Google when somebody looks at them. Nothing of it is stored,
 * so there is nothing to delete either.
 *
 * Everybody sees their own. Of others, they see it only if those share it, and never what is between members alone.
 */
@Injectable()
export class CorrespondenceService {
  private readonly kept = new Map<string, { end: number; answer: Promise<unknown> }>();

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly accounts: AccountsService,
    private readonly google: GoogleService,
  ) {}

  /** Undefined if there is no such contact or company, or the reader cannot see it. */
  async with(reader: Actor, id: string): Promise<Correspondence | undefined> {
    const addresses = await this.addressesOf(reader, id);
    if (!addresses) return undefined;
    const mailboxes = addresses.length ? await this.mailboxesFor(reader.id) : [];
    let isComplete = true;
    const ask = async <T>(
      permission: GooglePermission,
      find: (mailbox: Mailbox, token: string) => Promise<T[]>,
      about = "",
    ) => {
      const found = await Promise.all(
        mailboxes
          .filter(({ permissions }) => permissions.includes(permission))
          .map(async (mailbox) => {
            const name = [permission, mailbox.refreshToken, about].join(" ");
            const all = await this.keep(name, () => this.askAs(mailbox, find)).catch((error) => {
              console.error("Google:", error instanceof Error ? error.message : error);
              isComplete = false;
              return [] as T[];
            });
            return all.map((each) => ({ mailbox, each, isOwn: mailbox.actorId === reader.id }));
          }),
      );
      // First what is theirs, so that this is what stays if several have the same.
      return found.flat().toSorted((a, b) => Number(b.isOwn) - Number(a.isOwn));
    };
    const [mails, events] = await Promise.all([
      ask("read_mail", (_, token) => findMails(token, addresses), addresses.join(" ")),
      ask("read_calendars", (_, token) => findEvents(token)),
    ]);
    return {
      isOn: mailboxes.length > 0,
      isShared: mailboxes.some((each) => each.actorId === reader.id && each.sharesCorrespondence),
      isComplete,
      mails: mailsOf(mails),
      events: eventsOf(events, addresses),
    };
  }

  /** What to look for. Members are never customers: otherwise, anybody could read what is between others. */
  private async addressesOf(reader: Actor, id: string) {
    const isThere = and(isVisibleTo(reader), isNull(entity.deletedAt));
    const contacts = await this.db
      .select({ id: contact.id, email: contact.email })
      .from(contact)
      .innerJoin(entity, eq(entity.id, contact.id))
      .where(and(or(eq(contact.id, id), eq(contact.companyId, id)), isThere));
    const companies = await this.db
      .select({ id: company.id, email: company.email })
      .from(company)
      .innerJoin(entity, eq(entity.id, company.id))
      .where(and(eq(company.id, id), isThere));
    const all = [...companies, ...contacts];
    if (!all.some((each) => each.id === id)) return undefined;
    const addresses = new Set(
      all
        .map(({ email }) => emailSchema.safeParse(email).data)
        .filter((email): email is string => email !== undefined && !couldJoin(email)),
    );
    if (!addresses.size) return [];
    const members = await this.db
      .select({ email: account.email })
      .from(account)
      .where(inArray(account.email, [...addresses]));
    for (const { email } of members) addresses.delete(email);
    return [...addresses].toSorted().slice(0, MAX_ADDRESSES);
  }

  private async mailboxesFor(readerId: string): Promise<Mailbox[]> {
    const rows = await this.db
      .select({
        actorId: account.actorId,
        email: account.email,
        permissions: account.permissions,
        sharesCorrespondence: account.sharesCorrespondence,
        refreshToken: account.refreshToken,
      })
      .from(account)
      .innerJoin(actor, eq(actor.id, account.actorId))
      .where(
        and(
          isNull(actor.disabledAt),
          isNotNull(account.refreshToken),
          or(eq(account.actorId, readerId), eq(account.sharesCorrespondence, true)),
        ),
      );
    return rows.flatMap((row) => {
      const { actorId, refreshToken, permissions } = row;
      const isUseful = permissions.some(
        (each) => each === "read_mail" || each === "read_calendars",
      );
      if (!refreshToken || !isUseful) return [];
      return { ...row, refreshToken: decrypt(refreshToken, secretOf.google(actorId)) };
    });
  }

  private async askAs<T>(
    mailbox: Mailbox,
    find: (mailbox: Mailbox, token: string) => Promise<T[]>,
  ): Promise<T[]> {
    try {
      return await find(mailbox, await this.google.accessWith(mailbox.refreshToken));
    } catch (error) {
      if (!(error instanceof RevokedError)) throw error;
      // They took it back at Google. The settings then offer to allow it again.
      await this.accounts.forgetAccess(mailbox.actorId, mailbox.refreshToken);
      return [];
    }
  }

  /** In memory only, and only for a moment. Who may see it is decided before. */
  private keep<T>(name: string, ask: () => Promise<T>): Promise<T> {
    const key = createHash("sha256").update(name).digest("base64");
    const now = Date.now();
    for (const [each, { end }] of this.kept) if (end < now) this.kept.delete(each);
    const known = this.kept.get(key);
    if (known) return known.answer as Promise<T>;
    const answer = ask();
    const [oldest] = this.kept.keys();
    if (oldest && this.kept.size >= MAX_KEPT) this.kept.delete(oldest);
    this.kept.set(key, { end: now + KEPT_MS, answer });
    // The next one asks again.
    answer.catch(() => this.kept.delete(key));
    return answer;
  }
}

interface Found<T> {
  mailbox: Mailbox;
  each: T;
  isOwn: boolean;
}

/** One for each conversation, and only once if several of us got it. */
function mailsOf(found: Found<FoundMail>[]): CustomerMail[] {
  const messages = new Set<string>();
  const threads = new Set<string>();
  return found
    .filter(({ each }) => !messages.has(each.messageId) && messages.add(each.messageId))
    .toSorted((a, b) => b.each.at.localeCompare(a.each.at))
    .filter(({ mailbox, each }) => {
      const thread = `${mailbox.actorId} ${each.threadId}`;
      return !threads.has(thread) && threads.add(thread);
    })
    .slice(0, MAX_MAILS)
    .map(({ mailbox, each, isOwn }) => ({
      id: `${mailbox.actorId} ${each.id}`,
      actorId: mailbox.actorId,
      at: each.at,
      subject: each.subject,
      preview: each.preview,
      isFromCustomer: each.isFromCustomer,
      address: each.address,
      href: isOwn
        ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(mailbox.email)}#all/${encodeURIComponent(each.threadId)}`
        : null,
    }));
}

function eventsOf(found: Found<FoundEvent>[], addresses: string[]): CustomerEvent[] {
  const events = new Map<string, CustomerEvent>();
  const now = Date.now();
  for (const { mailbox, each, isOwn } of found) {
    if (!each.addresses.some((address) => addresses.includes(address))) continue;
    if (each.isPrivate && !isOwn) continue;
    const known = events.get(each.id);
    if (known) {
      known.actorIds.push(mailbox.actorId);
      continue;
    }
    events.set(each.id, {
      id: each.id,
      actorIds: [mailbox.actorId],
      title: each.title,
      startsAt: each.startsAt,
      isAllDay: each.isAllDay,
      isOver: Date.parse(each.endsAt) <= now,
      href: isOwn ? each.href : null,
    });
  }
  const all = [...events.values()].toSorted(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  );
  return [
    ...all.filter(({ isOver }) => !isOver).slice(0, MAX_AHEAD),
    ...all
      .filter(({ isOver }) => isOver)
      .toReversed()
      .slice(0, MAX_OVER),
  ];
}
