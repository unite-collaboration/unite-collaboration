import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { type Account, type AccountSettings, type SignIn, weaknessOf } from "@unite/contracts";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { ActorsService } from "../actors/actors.service.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { account, actor, confirmation, invitation } from "../database/schema.js";
import { letters } from "../mail/letters.js";
import { MailService } from "../mail/mail.service.js";
import { SyncService } from "../sync/sync.service.js";
import { AccessService, revokeSessions, signOutSessions } from "./access.service.js";
import { Limiter } from "./limiter.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { hashSecret, newSecret } from "./secrets.js";

type Purpose = (typeof confirmation.$inferSelect)["purpose"];
type AccountRow = typeof account.$inferSelect;

const HOURS: Record<Purpose, number> = { reset_password: 1, change_password: 24, change_email: 24 };
const NO_MAIL = "This server cannot send emails. Ask whoever runs it for a link";
const LINK_IS_OLD = "This link is no longer valid. Ask for a new one";

/** Where a request comes from. */
export interface Visitor {
  place: string;
  userAgent: string;
  /** What the device had from signing in before. */
  previous?: string | undefined;
}

/**
 * How people sign in, and how they change that. Two rules hold throughout: strangers never learn whether
 * an address has an account, and a new password or address counts only after a click in an email.
 *
 * Whoever changes an account locks its row first. That way, a sign-in with the old password cannot slip
 * past a change that is going on at the same moment.
 */
@Injectable()
export class AccountsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly access: AccessService,
    private readonly mail: MailService,
    private readonly limiter: Limiter,
    private readonly sync: SyncService,
  ) {}

  async signIn({ email, password }: SignIn, { place, userAgent, previous }: Visitor) {
    const here = `${email} ${place}`;
    this.limiter.take("signInFrom", place);
    this.limiter.take("signInHere", here);
    this.limiter.take("signInAs", email);
    const found = await this.findByEmail(email);
    const isRight = await verifyPassword(password, found?.passwordHash);
    const token =
      found &&
      isRight &&
      (await this.db.transaction(async (tx) => {
        const current = await lockAccount(tx, found.actorId);
        // It was changed while the old one was being checked.
        if (current?.passwordHash !== found.passwordHash) return undefined;
        return this.access.open(tx, found.actorId, userAgent, previous);
      }));
    const person = found && (await this.actors.find(found.actorId));
    // The same answer for every reason, so that it says nothing about who has an account.
    if (!token || !person) throw new UnauthorizedException("The email or password is wrong");
    this.limiter.giveBack("signInFrom", place);
    this.limiter.giveBack("signInHere", here);
    this.limiter.giveBack("signInAs", email);
    return { actor: person, token };
  }

  /** Null for people from before there were accounts, until they have one. */
  async find(actorId: string): Promise<Account | null> {
    const [found] = await this.db.select().from(account).where(eq(account.actorId, actorId));
    if (!found) return null;
    const [change] = await this.db
      .select()
      .from(confirmation)
      .where(
        and(
          eq(confirmation.actorId, actorId),
          eq(confirmation.purpose, "change_email"),
          gt(confirmation.expiresAt, sql`now()`),
        ),
      );
    const { email, emailAlerts } = found;
    return { email, emailAlerts, pendingEmail: change?.email ?? null };
  }

  async change(actorId: string, { name, emailAlerts }: AccountSettings) {
    if (name !== undefined) {
      await this.db.update(actor).set({ name }).where(eq(actor.id, actorId));
      this.sync.announce();
    }
    if (emailAlerts !== undefined) {
      await this.db.update(account).set({ emailAlerts }).where(eq(account.actorId, actorId));
    }
  }

  // Password

  /** Always looks the same from outside, whether there is an account or not. */
  askForReset(email: string, place: string) {
    if (!this.mail.enabled) throw new ServiceUnavailableException(NO_MAIL);
    this.limiter.take("resetFrom", place);
    this.mail.sendLater(async () => {
      const found = await this.findByEmail(email);
      if (!found) return;
      try {
        this.limiter.take("resetFor", email);
      } catch {
        // Nobody should be able to fill somebody's mailbox.
        return;
      }
      const token = await this.db.transaction(async (tx) => {
        const current = await lockAccount(tx, found.actorId);
        // Somebody may have changed the address right now. The old mailbox must not get a link any more.
        if (current?.email !== email) return undefined;
        return remember(tx, found.actorId, "reset_password");
      });
      if (token) await this.mail.send(email, letters.resetPassword(found.name, token));
    });
  }

  /** For whoever runs the server, to hand over in person. */
  async resetToken(actorId: string): Promise<string | undefined> {
    return this.db.transaction(async (tx) => {
      const current = await lockAccount(tx, actorId);
      return current && remember(tx, actorId, "reset_password");
    });
  }

  /** Signs out everywhere: whoever forgot the password may have had it stolen as well. */
  async reset(token: string, password: string, place: string) {
    this.limiter.take("linkFrom", place);
    const found = await this.findLink(token, "reset_password");
    this.refuseWeak(password, found);
    const passwordHash = await hashPassword(password);
    await this.db.transaction(async (tx) => {
      const { actorId } = await redeem(tx, token, "reset_password");
      await tx.update(account).set({ passwordHash }).where(eq(account.actorId, actorId));
      await signOutSessions(tx, actorId, null);
      // Somebody else may have asked for these.
      await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
    });
    this.access.announceEnd();
    this.tell(found.email, letters.passwordChanged(found.name));
  }

  async askForPassword(
    actorId: string,
    sessionId: string,
    { currentPassword, newPassword }: { currentPassword: string; newPassword: string },
  ) {
    const found = await this.confirmPassword(actorId, currentPassword);
    if (currentPassword === newPassword) {
      throw new BadRequestException("This is your password already");
    }
    this.refuseWeak(newPassword, found);
    this.limiter.take("sendMail", actorId);
    const passwordHash = await hashPassword(newPassword);
    const token = await this.rememberFor(found, "change_password", { passwordHash, sessionId });
    await this.mail.send(found.email, letters.confirmPassword(found.name, token));
  }

  /** The device where it was asked for stays signed in. */
  async confirmPasswordChange(token: string, place: string) {
    this.limiter.take("linkFrom", place);
    const found = await this.findLink(token, "change_password");
    await this.db.transaction(async (tx) => {
      const { actorId, passwordHash, sessionId } = await redeem(tx, token, "change_password");
      if (!passwordHash) throw new Error("A password change without a password");
      await tx.update(account).set({ passwordHash }).where(eq(account.actorId, actorId));
      await signOutSessions(tx, actorId, sessionId);
      await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
    });
    this.access.announceEnd();
    this.tell(found.email, letters.passwordChanged(found.name));
  }

  // Email address

  async askForEmail(
    actorId: string,
    { currentPassword, email }: { currentPassword: string; email: string },
  ) {
    const found = await this.confirmPassword(actorId, currentPassword);
    if (email === found.email) throw new BadRequestException("This is your address already");
    const [taken] = await this.db.select().from(account).where(eq(account.email, email));
    if (taken) throw new ConflictException("Somebody else uses this address");
    this.limiter.take("sendMail", actorId);
    const token = await this.rememberFor(found, "change_email", { email });
    await this.mail.send(email, letters.confirmEmail(found.name, token));
    this.tell(found.email, letters.emailChangeAsked(found.name, email));
  }

  async cancelEmail(actorId: string) {
    await this.db
      .delete(confirmation)
      .where(and(eq(confirmation.actorId, actorId), eq(confirmation.purpose, "change_email")));
  }

  async confirmEmailChange(token: string, place: string) {
    this.limiter.take("linkFrom", place);
    const found = await this.findLink(token, "change_email");
    const email = await this.db.transaction(async (tx) => {
      const change = await redeem(tx, token, "change_email");
      if (!change.email) throw new Error("A change of the address without an address");
      await moveTo(tx, change.actorId, change.email);
      return change.email;
    });
    this.tell(found.email, letters.emailChanged(found.name, email));
  }

  /** For whoever runs the server, if somebody has lost their mailbox. */
  async setEmail(actorId: string, email: string) {
    await this.db.transaction(async (tx) => {
      if (!(await lockAccount(tx, actorId))) throw new ConflictException("There is no account yet");
      await moveTo(tx, actorId, email);
    });
  }

  // Taking access away

  /** Ends everything somebody could still get in with, also for those they have just invited. */
  async disable(actorId: string) {
    await this.db.transaction(async (tx) => {
      await tx.update(actor).set({ disabledAt: sql`now()` }).where(eq(actor.id, actorId));
      await revokeSessions(tx, actorId);
      await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
      await tx.delete(invitation).where(eq(invitation.invitedBy, actorId));
      await tx.delete(invitation).where(eq(invitation.actorId, actorId));
    });
    this.access.announceEnd();
  }

  /** They sign in again as before. Devices from then stay signed out. */
  async enable(actorId: string) {
    await this.db.update(actor).set({ disabledAt: null }).where(eq(actor.id, actorId));
  }

  // Inside

  /** Disabled people do not count: for them, nothing works any more. */
  private async findByEmail(email: string) {
    return this.findPerson(eq(account.email, email));
  }

  private async findPerson(which: ReturnType<typeof eq>) {
    const [found] = await this.db
      .select({
        actorId: account.actorId,
        email: account.email,
        passwordHash: account.passwordHash,
        name: actor.name,
      })
      .from(account)
      .innerJoin(actor, eq(actor.id, account.actorId))
      .where(and(which, isNull(actor.disabledAt)));
    return found;
  }

  /** A device that somebody left open must not be enough to take over the account. */
  private async confirmPassword(actorId: string, password: string) {
    if (!this.mail.enabled) throw new ServiceUnavailableException(NO_MAIL);
    const found = await this.findPerson(eq(account.actorId, actorId));
    if (!found) throw new ConflictException("You have no email address and password yet");
    this.limiter.take("confirmPassword", actorId);
    if (!(await verifyPassword(password, found.passwordHash))) {
      // Not 401: the device would take that as being signed out.
      throw new BadRequestException("Your current password is wrong");
    }
    this.limiter.giveBack("confirmPassword", actorId);
    return found;
  }

  private rememberFor(
    { actorId, passwordHash }: Pick<AccountRow, "actorId" | "passwordHash">,
    purpose: Purpose,
    change: { email?: string; passwordHash?: string; sessionId?: string },
  ) {
    return this.db.transaction(async (tx) => {
      const current = await lockAccount(tx, actorId);
      if (current?.passwordHash !== passwordHash) {
        throw new ConflictException("Your password was changed just now");
      }
      return remember(tx, actorId, purpose, change);
    });
  }

  /** Whose link it is. It is used up only by `redeem`. */
  private async findLink(token: string, purpose: Purpose) {
    const [found] = await this.db.select().from(confirmation).where(isLink(token, purpose));
    const person = found && (await this.findPerson(eq(account.actorId, found.actorId)));
    if (!person) throw new BadRequestException(LINK_IS_OLD);
    return person;
  }

  private refuseWeak(password: string, { email, name }: { email: string; name: string }) {
    const weakness = weaknessOf(password, [email, name]);
    if (weakness) throw new BadRequestException(weakness);
  }

  private tell(email: string, news: ReturnType<typeof letters.passwordChanged>) {
    if (this.mail.enabled) this.mail.sendLater(() => this.mail.send(email, news));
  }
}

const isLink = (token: string, purpose: Purpose) =>
  and(
    eq(confirmation.tokenHash, hashSecret(token)),
    eq(confirmation.purpose, purpose),
    gt(confirmation.expiresAt, sql`now()`),
  );

/** Undefined for people who are disabled, so that nothing gets past that either. */
async function lockAccount(tx: Transaction, actorId: string) {
  const [found] = await tx
    .select({ account })
    .from(account)
    .innerJoin(actor, eq(actor.id, account.actorId))
    .where(and(eq(account.actorId, actorId), isNull(actor.disabledAt)))
    .for("update");
  return found?.account;
}

/** Makes a link. An older one for the same purpose stops working. */
async function remember(
  tx: Transaction,
  actorId: string,
  purpose: Purpose,
  {
    email,
    passwordHash,
    sessionId,
  }: { email?: string; passwordHash?: string; sessionId?: string } = {},
) {
  const token = newSecret();
  const values = {
    tokenHash: hashSecret(token),
    email: email ?? null,
    passwordHash: passwordHash ?? null,
    sessionId: sessionId ?? null,
    expiresAt: sql`now() + ${HOURS[purpose]} * interval '1 hour'`,
  };
  await tx
    .insert(confirmation)
    .values({ actorId, purpose, ...values })
    .onConflictDoUpdate({ target: [confirmation.actorId, confirmation.purpose], set: values });
  return token;
}

/** Uses up a link. Of two clicks at once, only one gets through. */
async function redeem(tx: Transaction, token: string, purpose: Purpose) {
  const [found] = await tx.select().from(confirmation).where(isLink(token, purpose));
  if (!found || !(await lockAccount(tx, found.actorId))) throw new BadRequestException(LINK_IS_OLD);
  const [used] = await tx.delete(confirmation).where(isLink(token, purpose)).returning();
  if (!used) throw new BadRequestException(LINK_IS_OLD);
  return used;
}

/** Links that went to the old mailbox stop working, and nobody else can be invited to the new one. */
async function moveTo(tx: Transaction, actorId: string, email: string) {
  await lockEmails(tx);
  const [taken] = await tx.select().from(account).where(eq(account.email, email));
  if (taken && taken.actorId !== actorId) {
    throw new ConflictException("Somebody else uses this address by now");
  }
  await tx.update(account).set({ email }).where(eq(account.actorId, actorId));
  await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
  await tx.delete(invitation).where(eq(invitation.email, email));
}

const EMAIL_LOCK = 7_303;
/** An address is either in use or invited. Two people must not decide about the same one at once. */
export const lockEmails = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(${EMAIL_LOCK})`);
