import { randomUUID } from "node:crypto";
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import type { Actor, DeviceSession } from "@unite/contracts";
import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, or, type SQL, sql } from "drizzle-orm";
import { Subject } from "rxjs";
import { ActorsService } from "../actors/actors.service.js";
import { Loop } from "../background/loop.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { confirmation, invitation, pushDevice, session } from "../database/schema.js";
import { hashSecret, newSecret } from "./secrets.js";

/** So that nobody takes one for the access token of an agent. */
const PREFIX = "unites_";
const CLEANUP_MS = 60 * 60_000;

/** Whoever has not opened unite for three months signs in again, and everyone does once a year. */
const isAlive = sql`${session.lastUsedAt} > now() - interval '90 days'
  and ${session.createdAt} > now() - interval '365 days'`;
export const isOpen = and(isNull(session.revokedAt), isNull(session.signedOutAt), isAlive) as SQL;

export interface Access {
  actor: Actor;
  /** Only people have sessions. Agents have a token that stays the same. */
  sessionId: string | undefined;
}

/** Who may use the server: people through a session per device, agents through their access token. */
@Injectable()
export class AccessService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly ended = new Subject<void>();
  /** Emits when somebody was signed out from elsewhere. */
  readonly endings = this.ended.asObservable();
  private readonly loop = new Loop("Removing old sessions", () => this.forgetOld(), CLEANUP_MS);

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
  ) {}

  onApplicationBootstrap() {
    this.loop.wake();
  }

  async onApplicationShutdown() {
    await this.loop.stop();
  }

  async find(token: string): Promise<Access | undefined> {
    const agent = await this.actors.findByToken(token);
    if (agent) return agent.disabled ? undefined : { actor: agent, sessionId: undefined };
    const [found] = await this.db
      .select({
        id: session.id,
        actorId: session.actorId,
        isStale: sql<boolean>`${session.lastUsedAt} < now() - interval '1 hour'`,
      })
      .from(session)
      .where(and(eq(session.tokenHash, hashSecret(token)), isOpen));
    const actor = found && (await this.actors.find(found.actorId));
    if (!actor || actor.disabled) return undefined;
    if (found.isStale) {
      await this.db.update(session).set({ lastUsedAt: sql`now()` }).where(eq(session.id, found.id));
    }
    return { actor, sessionId: found.id };
  }

  /**
   * Somebody took this access away on purpose, so the device should remove its copy. Anything else, such
   * as a session that is too old, is only a reason to sign in again.
   */
  async hasEnded(token: string): Promise<boolean> {
    const agent = await this.actors.findByToken(token);
    if (agent) return agent.disabled;
    const [found] = await this.db
      .select()
      .from(session)
      .where(eq(session.tokenHash, hashSecret(token)));
    if (!found) return false;
    return found.revokedAt !== null || ((await this.actors.find(found.actorId))?.disabled ?? false);
  }

  /**
   * Signs somebody in and returns the secret their device keeps. If it had one before, that is replaced,
   * so that every device is there once.
   */
  async open(
    tx: Database | Transaction,
    actorId: string,
    userAgent = "",
    previous?: string,
  ): Promise<string> {
    if (previous) await tx.delete(session).where(eq(session.tokenHash, hashSecret(previous)));
    const token = newSecret(PREFIX);
    const tokenHash = hashSecret(token);
    await tx
      .insert(session)
      .values({ id: randomUUID(), actorId, tokenHash, userAgent: userAgent.slice(0, 300) });
    return token;
  }

  /** Signs out by oneself. The device removes its copy anyway, so nothing has to be kept. */
  async close(token: string) {
    await this.db
      .delete(session)
      .where(and(eq(session.tokenHash, hashSecret(token)), isNull(session.revokedAt)));
    this.ended.next();
  }

  async list(actorId: string, currentId: string | undefined): Promise<DeviceSession[]> {
    const rows = await this.db
      .select()
      .from(session)
      .where(
        and(
          eq(session.actorId, actorId),
          isNull(session.revokedAt),
          // One that was signed out by a new password may be lost, so it can still be emptied.
          or(isOpen, isNotNull(session.signedOutAt)),
        ),
      )
      .orderBy(desc(session.lastUsedAt));
    return rows.map(({ id, userAgent, createdAt, lastUsedAt, signedOutAt }) => ({
      id,
      userAgent,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
      current: id === currentId,
      signedOut: signedOutAt !== null,
    }));
  }

  /** Signs out one device, or all but the current one. They remove their copy of the workspace. */
  async revoke(actorId: string, which: { id: string } | { exceptId: string }): Promise<number> {
    const count = await this.db.transaction((tx) =>
      revokeSessions(
        tx,
        actorId,
        "id" in which ? eq(session.id, which.id) : ne(session.id, which.exceptId),
      ),
    );
    this.ended.next();
    return count;
  }

  /** Which of these can no longer get in. For connections that stay open. */
  async endedAmong(open: readonly { actorId: string; sessionId: string | undefined }[]) {
    const disabled = new Set(
      (await this.actors.list()).filter((actor) => actor.disabled).map(({ id }) => id),
    );
    const ids = open.flatMap(({ sessionId }) => sessionId ?? []);
    const rows = ids.length
      ? await this.db
          .select({ id: session.id })
          .from(session)
          .where(and(inArray(session.id, ids), isOpen))
      : [];
    const alive = new Set(rows.map(({ id }) => id));
    return open.filter(
      ({ actorId, sessionId }) => disabled.has(actorId) || (sessionId && !alive.has(sessionId)),
    );
  }

  /** After something changed that may have ended sessions. */
  announceEnd() {
    this.ended.next();
  }

  private async forgetOld() {
    await this.db.delete(session).where(lt(session.createdAt, sql`now() - interval '400 days'`));
    await this.db.delete(confirmation).where(lt(confirmation.expiresAt, sql`now()`));
    // For a while, people can still see whom they invited, and send it again.
    await this.db
      .delete(invitation)
      .where(lt(invitation.expiresAt, sql`now() - interval '30 days'`));
    return false;
  }
}

/** Ends sessions so that their devices remove what they have. */
export const revokeSessions = (tx: Transaction, actorId: string, which?: SQL) =>
  end(tx, actorId, { revokedAt: new Date() }, which);

/**
 * Ends sessions because the password changed. What is on the devices stays, with all that was not sent
 * yet: whoever knows the new password goes on from there.
 */
export const signOutSessions = (tx: Transaction, actorId: string, exceptId: string | null) =>
  end(
    tx,
    actorId,
    { signedOutAt: new Date() },
    and(isNull(session.signedOutAt), exceptId ? ne(session.id, exceptId) : undefined),
  );

async function end(
  tx: Transaction,
  actorId: string,
  change: { revokedAt: Date } | { signedOutAt: Date },
  which: SQL | undefined,
) {
  const rows = await tx
    .update(session)
    .set(change)
    .where(and(eq(session.actorId, actorId), isNull(session.revokedAt), which))
    .returning({ id: session.id });
  const ids = rows.map(({ id }) => id);
  if (ids.length) await tx.delete(pushDevice).where(inArray(pushDevice.sessionId, ids));
  return ids.length;
}
