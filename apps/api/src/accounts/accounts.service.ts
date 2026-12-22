import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  type Account,
  type AccountSettings,
  type NewPasskey,
  type NewWayIn,
  type Proof,
  type SignIn,
  type UsedPasskey,
  weaknessOf,
} from "@unite/contracts";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { ActorsService } from "../actors/actors.service.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { account, actor, confirmation, invitation, passkey, session } from "../database/schema.js";
import { letters } from "../mail/letters.js";
import { MailService } from "../mail/mail.service.js";
import { SyncService } from "../sync/sync.service.js";
import { AccessService, isOpen, revokeSessions, signOutSessions } from "./access.service.js";
import { Limiter } from "./limiter.js";
import { notePasskeyUse, PasskeysService, storePasskey, type UsedRow } from "./passkeys.service.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { hashSecret, newSecret } from "./secrets.js";

type Purpose = (typeof confirmation.$inferSelect)["purpose"];
type AccountRow = typeof account.$inferSelect;

const HOURS: Record<Purpose, number> = { reset_password: 1, change_password: 24, change_email: 24 };
const NO_MAIL = "This server cannot send emails. Ask whoever runs it for a link";
const LAST_WAY_IN = "You could not sign in any more. Add a passkey or a password first";
const CHANGED_MEANWHILE = "Your account was changed just now. Try again";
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
 * Passkeys and a password are ways in with equal rights. Everybody has at least one, and whoever changes
 * something has to use one again. A link from an email starts over: then only the new one is left.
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
    private readonly passkeys: PasskeysService,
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

  askForPasskey(place: string) {
    this.limiter.take("passkeyFrom", place);
    return this.passkeys.askForKnown({ to: "sign in" });
  }

  /** The passkey says who it is, so no address is needed. */
  async signInWithPasskey(given: UsedPasskey, { place, userAgent, previous }: Visitor) {
    this.limiter.take("signInFrom", place);
    const used = await this.passkeys.checkKnown(given, "sign in").catch((error) => {
      throw error instanceof BadRequestException ? new UnauthorizedException(error.message) : error;
    });
    const token = await this.db.transaction(async (tx) => {
      if (!(await lockAccount(tx, used.actorId)) || !(await notePasskeyUse(tx, used)))
        return undefined;
      return this.access.open(tx, used.actorId, userAgent, previous);
    });
    const person = await this.actors.find(used.actorId);
    if (!token || !person) throw new UnauthorizedException("This passkey was removed");
    this.limiter.giveBack("signInFrom", place);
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
    return {
      email,
      emailAlerts,
      pendingEmail: change?.email ?? null,
      hasPassword: found.passwordHash !== null,
      passkeys: (await this.passkeys.of(actorId)).map((each) => ({
        id: each.id,
        userAgent: each.userAgent,
        synced: each.synced,
        createdAt: each.createdAt.toISOString(),
        lastUsedAt: each.lastUsedAt?.toISOString() ?? null,
      })),
    };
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

  // Passkeys

  /** For `Proof`: the browser then offers only the passkeys of this person. */
  askForProof(actorId: string) {
    this.limiter.take("passkeyFrom", actorId);
    return this.passkeys.askForKnown({ to: "prove", actorId });
  }

  async askForNewPasskey(actorId: string, proof: Proof) {
    const { person, used } = await this.prove(actorId, proof);
    if (used) await this.db.transaction((tx) => notePasskeyUse(tx, used));
    return this.passkeys.askForNew({ to: "add", actorId }, person);
  }

  /** Whoever gets here has proved who they are when they asked. */
  async addPasskey(actorId: string, sessionId: string, given: NewPasskey, userAgent: string) {
    const { actorId: askedBy, made } = await this.passkeys.checkNew(
      { to: "add" },
      given,
      userAgent,
    );
    if (askedBy !== actorId) throw new BadRequestException("This passkey is for somebody else");
    const found = await this.findPerson(eq(account.actorId, actorId));
    await this.db.transaction(async (tx) => {
      const current = await lockAccount(tx, actorId);
      const [here] = await tx
        .select()
        .from(session)
        .where(and(eq(session.id, sessionId), isOpen));
      // Somebody started over right now, and this device is one of those that had to go.
      if (!current || !here) throw new UnauthorizedException();
      await storePasskey(tx, actorId, made);
    });
    if (found) this.tell(found.email, letters.passkeyAdded(found.name));
  }

  async removePasskey(actorId: string, id: string, proof: Proof) {
    const { person, used } = await this.prove(actorId, proof);
    await this.db.transaction(async (tx) => {
      const current = await lockProven(tx, person, used);
      const all = await tx.select().from(passkey).where(eq(passkey.actorId, actorId));
      if (!all.some((each) => each.id === id)) throw new NotFoundException();
      if (all.length === 1 && !current.passwordHash) throw new ConflictException(LAST_WAY_IN);
      await tx.delete(passkey).where(eq(passkey.id, id));
    });
    this.tell(person.email, letters.passkeyRemoved(person.name));
  }

  // Password

  /** For whoever has a passkey and does not want to be asked for a password by anybody. */
  async removePassword(actorId: string, proof: Proof) {
    const { person, used } = await this.prove(actorId, proof);
    if (!person.passwordHash) return;
    await this.db.transaction(async (tx) => {
      await lockProven(tx, person, used);
      const [other] = await tx.select().from(passkey).where(eq(passkey.actorId, actorId)).limit(1);
      if (!other) throw new ConflictException(LAST_WAY_IN);
      await tx.update(account).set({ passwordHash: null }).where(eq(account.actorId, actorId));
      // Whoever knew it may have asked for a new one.
      await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
    });
    this.tell(person.email, letters.passwordRemoved(person.name));
  }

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

  /** For somebody who starts over with a passkey. */
  async askForResetPasskey(token: string, place: string) {
    this.limiter.take("linkFrom", place);
    const found = await this.findLink(token, "reset_password");
    const question = { to: "reset", actorId: found.actorId, tokenHash: hashSecret(token) } as const;
    return this.passkeys.askForNew(question, found);
  }

  /**
   * Starts over with a new password or passkey. All others stop working, and it signs out everywhere:
   * whoever lost their way in may have had it stolen.
   */
  async reset(
    token: string,
    { password, passkey: given }: NewWayIn,
    { place, userAgent }: Visitor,
  ) {
    this.limiter.take("linkFrom", place);
    const found = await this.findLink(token, "reset_password");
    if (password) this.refuseWeak(password, found);
    const link = hashSecret(token);
    const made =
      given && (await this.passkeys.checkNew({ to: "reset", link }, given, userAgent)).made;
    const passwordHash = password ? await hashPassword(password) : null;
    if (!made && !passwordHash) throw new BadRequestException("Choose a password or a passkey");
    await this.db.transaction(async (tx) => {
      const { actorId } = await redeem(tx, token, "reset_password");
      await tx.update(account).set({ passwordHash }).where(eq(account.actorId, actorId));
      await tx.delete(passkey).where(eq(passkey.actorId, actorId));
      if (made) await storePasskey(tx, actorId, made);
      await signOutSessions(tx, actorId, null);
      // Somebody else may have asked for these.
      await tx.delete(confirmation).where(eq(confirmation.actorId, actorId));
    });
    this.access.announceEnd();
    this.tell(found.email, letters.startedOver(found.name));
  }

  async askForPassword(
    actorId: string,
    sessionId: string,
    { proof, newPassword }: { proof: Proof; newPassword: string },
  ) {
    this.needMail();
    const { person: found, used } = await this.prove(actorId, proof);
    if (proof.password === newPassword) {
      throw new BadRequestException("This is your password already");
    }
    this.refuseWeak(newPassword, found);
    this.limiter.take("sendMail", actorId);
    const passwordHash = await hashPassword(newPassword);
    const token = await this.rememberFor(found, used, "change_password", {
      passwordHash,
      sessionId,
    });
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

  async askForEmail(actorId: string, { proof, email }: { proof: Proof; email: string }) {
    this.needMail();
    const { person: found, used } = await this.prove(actorId, proof);
    if (email === found.email) throw new BadRequestException("This is your address already");
    const [taken] = await this.db.select().from(account).where(eq(account.email, email));
    if (taken) throw new ConflictException("Somebody else uses this address");
    this.limiter.take("sendMail", actorId);
    const token = await this.rememberFor(found, used, "change_email", { email });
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

  private needMail() {
    if (!this.mail.enabled) throw new ServiceUnavailableException(NO_MAIL);
  }

  /** A device that somebody left open must not be enough to take over the account. */
  private async prove(actorId: string, { password, passkey: given }: Proof) {
    const person = await this.findPerson(eq(account.actorId, actorId));
    if (!person) throw new ConflictException("You have no account yet");
    this.limiter.take("confirmPassword", actorId);
    // Not 401: the device would take that as being signed out.
    const used = given && (await this.passkeys.checkKnown(given, "prove", actorId));
    if (!used && !(await verifyPassword(password ?? "", person.passwordHash))) {
      throw new BadRequestException("Your password is wrong");
    }
    this.limiter.giveBack("confirmPassword", actorId);
    return { person, used };
  }

  private rememberFor(
    person: Person,
    used: UsedRow | undefined,
    purpose: Purpose,
    change: { email?: string; passwordHash?: string; sessionId?: string },
  ) {
    return this.db.transaction(async (tx) => {
      await lockProven(tx, person, used);
      return remember(tx, person.actorId, purpose, change);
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

type Person = Pick<AccountRow, "actorId" | "passwordHash">;

/** Refuses if what somebody proved themselves with was replaced since. */
async function lockProven(tx: Transaction, person: Person, used: UsedRow | undefined) {
  const current = await lockAccount(tx, person.actorId);
  const isSame = used
    ? await notePasskeyUse(tx, used)
    : current?.passwordHash === person.passwordHash;
  if (!current || !isSame) throw new ConflictException(CHANGED_MEANWHILE);
  return current;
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
