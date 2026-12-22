import { randomUUID, type UUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  type AcceptInvitation,
  type Actor,
  type Invitation,
  type InvitationDetails,
  type InvitationSent,
  type Invite,
  weaknessOf,
} from "@unite/contracts";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { ActorsService } from "../actors/actors.service.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { account, actor, invitation } from "../database/schema.js";
import { letters, linkTo } from "../mail/letters.js";
import { MailError, MailService } from "../mail/mail.service.js";
import { SyncService } from "../sync/sync.service.js";
import { AccessService, signOutSessions } from "./access.service.js";
import { lockEmails, type Visitor } from "./accounts.service.js";
import { Limiter } from "./limiter.js";
import { PasskeysService, storePasskey } from "./passkeys.service.js";
import { hashPassword } from "./passwords.js";
import { hashSecret, newSecret } from "./secrets.js";

type Preparation = Invite & { invitedBy?: string | null; actorId?: string | null };
type Row = typeof invitation.$inferSelect;
const NOT_VALID = "This invitation is no longer valid. Ask for a new one";
const expiresAt = sql`now() + interval '7 days'`;

/** The only way to join: nobody can register by themselves. */
@Injectable()
export class InvitationsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly access: AccessService,
    private readonly mail: MailService,
    private readonly limiter: Limiter,
    private readonly sync: SyncService,
    private readonly passkeys: PasskeysService,
  ) {}

  async list(): Promise<Invitation[]> {
    const rows = await this.db.select().from(invitation).orderBy(desc(invitation.createdAt));
    return rows.map(toInvitation);
  }

  /** Inviting somebody again makes the earlier link useless. */
  async invite({ email, name }: Invite, by: Actor): Promise<InvitationSent> {
    this.limiter.take("sendMail", by.id);
    const { row, token } = await this.prepare({ email, name, invitedBy: by.id });
    return this.send(row, token, by.name);
  }

  async sendAgain(id: string, by: Actor): Promise<InvitationSent> {
    this.limiter.take("sendMail", by.id);
    const token = newSecret();
    const [row] = await this.db
      .update(invitation)
      .set({ tokenHash: hashSecret(token), expiresAt, invitedBy: by.id })
      .where(eq(invitation.id, id))
      .returning();
    if (!row) throw new NotFoundException("This invitation does not exist any more");
    return this.send(row, token, by.name);
  }

  async withdraw(id: string) {
    await this.db.delete(invitation).where(eq(invitation.id, id));
  }

  /**
   * Also for whoever runs the server. `actorId` is somebody who has been here since before there were
   * accounts, and gets one.
   */
  async prepare({ email, name, invitedBy = null, actorId = null }: Preparation) {
    const token = newSecret();
    return this.db.transaction(async (tx) => {
      await lockEmails(tx);
      const [taken] = await tx.select().from(account).where(eq(account.email, email));
      if (taken) throw new ConflictException("Somebody with this address is a member already");
      if (actorId) await tx.delete(invitation).where(eq(invitation.actorId, actorId));
      const values = { name, invitedBy, tokenHash: hashSecret(token), expiresAt };
      const [row] = await tx
        .insert(invitation)
        .values({ id: randomUUID(), email, actorId, ...values })
        // For whom it was does not change, or somebody could turn it into an invitation for a stranger.
        .onConflictDoUpdate({
          target: invitation.email,
          set: actorId ? { ...values, actorId } : values,
        })
        .returning();
      if (!row) throw new Error("The invitation was not saved");
      return { row, token };
    });
  }

  async open(token: string, place: string): Promise<InvitationDetails> {
    this.limiter.take("linkFrom", place);
    const { email, name, invitedBy } = await this.findValid(token);
    const inviter = invitedBy ? await this.actors.find(invitedBy) : undefined;
    return { email, name, invitedBy: inviter?.name ?? null };
  }

  /** For joining with a passkey. It carries the id that its person is going to have. */
  async askForPasskey(token: string, name: string, place: string) {
    this.limiter.take("linkFrom", place);
    const { email, actorId } = await this.findValid(token);
    const question = {
      to: "join",
      actorId: actorId ?? randomUUID(),
      tokenHash: hashSecret(token),
    } as const;
    return this.passkeys.askForNew(question, { email, name });
  }

  async accept(
    { token, name, password, passkey: given }: AcceptInvitation,
    { place, userAgent, previous }: Visitor,
  ) {
    this.limiter.take("linkFrom", place);
    const { email } = await this.findValid(token);
    const weakness = password && weaknessOf(password, [email, name]);
    if (weakness) throw new BadRequestException(weakness);
    const link = hashSecret(token);
    const checked = given && (await this.passkeys.checkNew({ to: "join", link }, given, userAgent));
    const passwordHash = password ? await hashPassword(password) : null;
    if (!checked && !passwordHash) throw new BadRequestException("Choose a password or a passkey");
    const result = await this.db.transaction(async (tx) => {
      await lockEmails(tx);
      // Uses it up: of two clicks at once, only one gets through.
      const [used] = await tx.delete(invitation).where(isValid(token)).returning();
      if (!used) throw new BadRequestException(NOT_VALID);
      const known = used.actorId;
      // Whoever runs the server gave the same link to somebody else, between the question and the answer.
      if (known && checked && checked.actorId !== known) throw new BadRequestException(NOT_VALID);
      const actorId =
        known ??
        (await this.actors.createPerson(tx, name, checked?.actorId as UUID | undefined)).id;
      if (known) {
        const [renamed] = await tx
          .update(actor)
          .set({ name })
          .where(and(eq(actor.id, known), isNull(actor.disabledAt)))
          .returning();
        if (!renamed) throw new BadRequestException(NOT_VALID);
        // Their access token from before does not work beside the new way in.
        await signOutSessions(tx, known, null);
      }
      await tx.insert(account).values({ actorId, email: used.email, passwordHash });
      if (checked) await storePasskey(tx, actorId, checked.made);
      return { actorId, token: await this.access.open(tx, actorId, userAgent, previous) };
    });
    this.access.announceEnd();
    this.sync.announce();
    const joined = await this.actors.find(result.actorId);
    if (!joined) throw new Error("Whoever joined is not there");
    return { actor: joined, token: result.token };
  }

  private async findValid(token: string): Promise<Row> {
    const [found] = await this.db.select().from(invitation).where(isValid(token));
    if (!found) throw new BadRequestException(NOT_VALID);
    return found;
  }

  private async send(row: Row, token: string, invitedBy: string): Promise<InvitationSent> {
    const invited = toInvitation(row);
    if (!this.mail.enabled) return { ...invited, sent: false, link: linkTo("invitation", token) };
    try {
      await this.mail.send(row.email, letters.invitation(row.name, invitedBy, token));
      return { ...invited, sent: true };
    } catch (error) {
      if (!(error instanceof MailError)) throw error;
      return { ...invited, sent: false };
    }
  }
}

const isValid = (token: string) =>
  and(eq(invitation.tokenHash, hashSecret(token)), gt(invitation.expiresAt, sql`now()`));

const toInvitation = ({ id, email, name, invitedBy, createdAt, expiresAt }: Row): Invitation => ({
  id,
  email,
  name,
  invitedBy,
  createdAt: createdAt.toISOString(),
  expiresAt: expiresAt.toISOString(),
});
