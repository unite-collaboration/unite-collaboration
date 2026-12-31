import { ConflictException, Injectable } from "@nestjs/common";
import { type Account, type AccountSettings, type Actor, personNameSchema } from "@unite/contracts";
import { and, asc, eq, exists, inArray, isNull, or, sql } from "drizzle-orm";
import { ActorsService } from "../actors/actors.service.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  account,
  actor,
  actorPhoto,
  agentCode,
  agentGrant,
  identity,
  session,
  sharedVoice,
} from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { lockVoices } from "../voices/voices.service.js";
import { AccessService, isOpen, revokeSessions } from "./access.service.js";
import { couldJoin, mayJoin } from "./members.js";
import { PhotosService } from "./photos.service.js";
import { type Question, type SignedInPerson, SignInError } from "./sign-in.service.js";

/**
 * Who belongs to which account elsewhere. Whoever `MEMBERS` lets in joins by signing in for the first time.
 *
 * Whoever changes an account takes the lock first, and then its row. That way, two people never get the same
 * address, and nobody slips in while they are being disabled.
 */
@Injectable()
export class AccountsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly access: AccessService,
    private readonly sync: SyncService,
    private readonly photos: PhotosService,
  ) {}

  /** Signs in whoever comes back from the provider. */
  async signIn(person: SignedInPerson, question: Question, userAgent: string) {
    if (!mayJoin(person)) throw new SignInError("not-a-member");
    const result = await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      if (question.actorId) await provesSession(tx, question.actorId, question.previousHash);
      const { actorId, hasAccount, isFirst } = await this.whoIs(tx, person, question.actorId);
      const isBack = await welcomeBack(tx, actorId);
      const current = await lockEnabled(tx, actorId);
      if (!current) throw new SignInError("disabled");
      // People change their name there. Without one there, they keep what they have.
      const { data: name = current.name } = personNameSchema.safeParse(person.name);
      const isRenamed = name !== current.name;
      if (isRenamed) await tx.update(actor).set({ name }).where(eq(actor.id, actorId));
      const [taken] = await tx.select().from(account).where(eq(account.email, person.email));
      const change = {
        company: person.company ?? "",
        // Somebody else had it, and has not signed in with their new one yet.
        ...((!taken || taken.actorId === actorId) && { email: person.email }),
      };
      if (hasAccount) await tx.update(account).set(change).where(eq(account.actorId, actorId));
      else await tx.insert(account).values({ ...change, actorId, email: person.email });
      await tx
        .insert(identity)
        .values({ provider: person.kind, subject: person.id, actorId })
        .onConflictDoNothing();
      return {
        actorId,
        isNews: isFirst || isRenamed || isBack,
        token: await this.access.open(tx, actorId, userAgent, question.previousHash),
      };
    });
    if (result.isNews) this.sync.announce();
    // The others say nothing, or could send the server anywhere.
    if (person.kind === "google" && person.picture)
      void this.photos.takeFromGoogle(result.actorId, person.picture);
    return result;
  }

  /**
   * Adds somebody before they sign in, so that they can already be responsible for something. They get no
   * email. Whoever signs in with this address first is them, if `MEMBERS` lets them in. Adding somebody
   * again changes nothing.
   */
  async invite(email: string, name: string): Promise<Actor> {
    const { actorId, isNew } = await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      const [known] = await tx.select().from(account).where(eq(account.email, email));
      if (known) return { actorId: known.actorId, isNew: false };
      const { id } = await this.actors.createPerson(tx, name);
      await tx.insert(account).values({ actorId: id, email });
      return { actorId: id, isNew: true };
    });
    if (isNew) this.sync.announce();
    const found = await this.actors.find(actorId);
    if (!found) throw new Error(`There is no actor ${actorId}`);
    return found;
  }

  /**
   * Takes access away from whoever `MEMBERS` does not name any more. Once it does again, they only have to sign in. If it
   * names nobody who is here, that is more likely a mistake, so nothing happens to anybody.
   */
  async endFormerMembers() {
    const hasSession = exists(
      this.db
        .select()
        .from(session)
        .where(and(eq(session.actorId, account.actorId), isOpen)),
    );
    const hasIdentity = exists(
      this.db.select().from(identity).where(eq(identity.actorId, account.actorId)),
    );
    const people = await this.db
      .select({
        id: actor.id,
        name: actor.name,
        email: account.email,
        company: account.company,
      })
      .from(account)
      .innerJoin(actor, eq(actor.id, account.actorId))
      .where(and(isNull(actor.disabledAt), or(hasIdentity, hasSession)));
    const former = people.filter(({ email, company }) =>
      // The provider may say that they belong to a company with another domain than their address.
      company === null ? !couldJoin(email) : !mayJoin({ email, company: company || undefined }),
    );
    if (!former.length) return;
    if (former.length === people.length) {
      console.warn(
        "MEMBERS names nobody who has access. That looks like a mistake, so everybody keeps it. If it is meant so, take it away with: disable <name>",
      );
      return;
    }
    for (const { id, name, company } of former) {
      // Whether they really have to go is only certain if the provider has said where they belong.
      if (company === null) await this.askAgain(id);
      else await this.end(id, (tx) => markFormer(tx, id));
      console.warn(
        `${name} is not in MEMBERS any more and was signed out. Once they are in there again, they can sign in as before.`,
      );
    }
  }

  /** They have to sign in again, which decides whether they still may. Their devices keep what they have until then. */
  private async askAgain(actorId: string) {
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      await tx.update(actor).set({ disabledAt: sql`now()` }).where(eq(actor.id, actorId));
      await markFormer(tx, actorId);
      await tx.delete(session).where(and(eq(session.actorId, actorId), isNull(session.revokedAt)));
    });
    this.access.announceEnd();
    this.sync.announce();
  }

  /** Null for people from before there were accounts, until they have one. */
  async find(actorId: string): Promise<Account | null> {
    const [found] = await this.db.select().from(account).where(eq(account.actorId, actorId));
    if (!found) return null;
    const { email, emailAlerts, language } = found;
    const known = await this.db
      .select({ provider: identity.provider })
      .from(identity)
      .where(eq(identity.actorId, actorId))
      .orderBy(asc(identity.provider));
    const photos = await this.db
      .select({ isOwn: actorPhoto.isOwn })
      .from(actorPhoto)
      .where(eq(actorPhoto.actorId, actorId));
    return {
      email,
      providers: known.map(({ provider }) => provider),
      emailAlerts,
      language,
      hasOwnPhoto: photos.some(({ isOwn }) => isOwn),
      hasProviderPhoto: photos.some(({ isOwn }) => !isOwn),
    };
  }

  async change(actorId: string, settings: AccountSettings) {
    if (Object.values(settings).every((value) => value === undefined)) return;
    await this.db.update(account).set(settings).where(eq(account.actorId, actorId));
  }

  /**
   * For whoever runs the server, if somebody has another account elsewhere from now on. The next one to sign in
   * with this address is them.
   */
  async setEmail(actorId: string, email: string) {
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      const [taken] = await tx.select().from(account).where(eq(account.email, email));
      if (taken && taken.actorId !== actorId) {
        throw new ConflictException("Somebody else uses this address");
      }
      const change = { email, company: null };
      await tx
        .insert(account)
        .values({ actorId, ...change })
        .onConflictDoUpdate({ target: account.actorId, set: change });
      await tx.delete(identity).where(eq(identity.actorId, actorId));
    });
  }

  /** Ends everything somebody could still get in with. */
  async disable(actorId: string) {
    await this.end(actorId, async () => {});
  }

  /**
   * Somebody deletes their own account. Everything about them goes that nobody else needs. What they made belongs to the workspace, so
   * it stays, with their name. Whoever signs in again later is somebody new.
   */
  async remove(actorId: string) {
    await this.end(actorId, async (tx) => {
      await tx.delete(actorPhoto).where(eq(actorPhoto.actorId, actorId));
      await lockVoices(tx);
      await tx.delete(sharedVoice).where(eq(sharedVoice.actorId, actorId));
      await tx.delete(account).where(eq(account.actorId, actorId));
    });
  }

  private async end(actorId: string, andThen: (tx: Transaction) => Promise<void>) {
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      await tx.update(actor).set({ disabledAt: sql`now()` }).where(eq(actor.id, actorId));
      await revokeSessions(tx, actorId);
      await tx.delete(agentCode).where(eq(agentCode.ownerId, actorId));
      const agents = tx.select({ id: actor.id }).from(actor).where(eq(actor.ownerId, actorId));
      await tx.delete(agentGrant).where(inArray(agentGrant.agentId, agents));
      await tx.update(account).set({ isFormer: false }).where(eq(account.actorId, actorId));
      await andThen(tx);
    });
    this.access.announceEnd();
    this.sync.announce();
  }

  /** They sign in again as before. Devices from then stay signed out. */
  async enable(actorId: string) {
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      await tx.update(actor).set({ disabledAt: null }).where(eq(actor.id, actorId));
      await tx.update(account).set({ isFormer: false }).where(eq(account.actorId, actorId));
    });
  }

  /** Which member this is. `expected` is who was signed in on this device and wants to connect an account. */
  private async whoIs(tx: Transaction, { kind, id, email }: SignedInPerson, expected?: string) {
    const [known] = await tx
      .select()
      .from(identity)
      .where(and(eq(identity.provider, kind), eq(identity.subject, id)));
    if (known) {
      if (expected && known.actorId !== expected) throw new SignInError("other-account");
      return { actorId: known.actorId, hasAccount: true, isFirst: false };
    }
    const [named] = await tx.select().from(account).where(eq(account.email, email));
    const elsewhere = await this.providersOf(tx, named?.actorId);
    if (expected) {
      if (named && named.actorId !== expected) throw new SignInError("other-account");
      const own = await this.providersOf(tx, expected);
      if (own.includes(kind)) throw new SignInError("other-account");
      const [has] = await tx.select().from(account).where(eq(account.actorId, expected));
      return { actorId: expected, hasAccount: has !== undefined, isFirst: !own.length };
    }
    if (named) {
      // The address went from one person to another, who must not become the first one.
      if (elsewhere.includes(kind)) throw new SignInError("other-account");
      // The same may have happened between two providers, so only they themselves can say that both are them.
      if (elsewhere.length) throw new SignInError("signs-in-elsewhere");
      return { actorId: named.actorId, hasAccount: true, isFirst: true };
    }
    // Whoever has no name there.
    const called = (email.split("@")[0] ?? email).slice(0, 100);
    const { id: actorId } = await this.actors.createPerson(tx, called);
    return { actorId, hasAccount: false, isFirst: true };
  }

  private async providersOf(tx: Transaction, actorId = "") {
    if (!actorId) return [];
    const rows = await tx.select().from(identity).where(eq(identity.actorId, actorId));
    return rows.map(({ provider }) => provider);
  }
}

/**
 * The question comes from a cookie, which anybody can write themselves, and everybody here knows the ids of the others. Only the
 * browser with a session of this person knows its token, and so its hash.
 */
async function provesSession(tx: Transaction, actorId: string, tokenHash = "") {
  const isTheirs = and(eq(session.actorId, actorId), eq(session.tokenHash, tokenHash), isOpen);
  const [open] = await tx.select({ id: session.id }).from(session).where(isTheirs);
  if (!open) throw new SignInError("expired");
}

const markFormer = async (tx: Transaction, actorId: string) => {
  await tx.update(account).set({ isFormer: true }).where(eq(account.actorId, actorId));
};

/** `MEMBERS` names them again. Whoever was disabled by hand stays it. */
async function welcomeBack(tx: Transaction, actorId: string) {
  const [found] = await tx
    .update(account)
    .set({ isFormer: false })
    .where(and(eq(account.actorId, actorId), eq(account.isFormer, true)))
    .returning();
  if (found) await tx.update(actor).set({ disabledAt: null }).where(eq(actor.id, actorId));
  return found !== undefined;
}

/** Undefined for people who are disabled. */
async function lockEnabled(tx: Transaction, actorId: string) {
  const [found] = await tx.select().from(actor).where(eq(actor.id, actorId)).for("update");
  return found?.disabledAt === null ? found : undefined;
}

const ACCOUNTS_LOCK = 7_303;
export const lockAccounts = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(${ACCOUNTS_LOCK})`);
