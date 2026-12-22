import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type { NewPasskey, UsedPasskey } from "@unite/contracts";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, passkey } from "../database/schema.js";
import { publicUrl } from "../public-url.js";

const MAX_PER_PERSON = 20;
const MAX_OPEN = 20_000;
const TIME_TO_ANSWER = 5 * 60_000;
const DID_NOT_WORK = "This passkey does not work here. Try again, or use another way";

/**
 * What a passkey is asked for. An answer counts only for the question it was given to, and `actorId` is
 * whose passkey it has to be.
 */
type Question =
  | { to: "sign in" }
  | { to: "prove"; actorId: string }
  | { to: "add"; actorId: string }
  /** With a link from an email. `tokenHash` is which one. */
  | { to: "join" | "reset"; actorId: string; tokenHash: string };
type ToMake = Exclude<Question, { to: "sign in" | "prove" }>;
type ToUse = Exclude<Question, ToMake>;

type Row = typeof passkey.$inferSelect;
/** A passkey that was made and checked, but is not stored yet. */
export type CheckedPasskey = Omit<typeof passkey.$inferInsert, "actorId">;

/**
 * Asks browsers for passkeys, and checks what they answer. A passkey belongs to the domain in
 * `PUBLIC_URL`: with another one, all of them stop working.
 */
@Injectable()
export class PasskeysService {
  /** In memory, as there is only one server. After a restart, people press the button once more. */
  private readonly open = new Map<string, { question: Question; until: number }>();

  constructor(@InjectDatabase() private readonly db: Database) {}

  /** For making a new one. The passkey carries the id of the person, so signing in needs no address. */
  async askForNew(question: ToMake, { email, name }: { email: string; name: string }) {
    // After a reset, only the new one is left, so it may be on the same device as an old one.
    const known = question.to === "add" ? await this.of(question.actorId) : [];
    if (known.length >= MAX_PER_PERSON) {
      throw new ConflictException("You have too many passkeys. Remove one first");
    }
    const options = await generateRegistrationOptions({
      rpName: "unite",
      rpID: publicUrl().hostname,
      userID: new TextEncoder().encode(question.actorId),
      userName: email,
      userDisplayName: name,
      timeout: TIME_TO_ANSWER,
      attestationType: "none",
      excludeCredentials: known.map(toDescriptor),
      // It replaces a password, so it has to be on the device, and ask for a face, finger or PIN.
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    this.remember(options.challenge, question);
    return options;
  }

  /** For using one. Without a person, the browser offers whatever it has for this domain. */
  async askForKnown(question: ToUse) {
    const known = "actorId" in question ? await this.of(question.actorId) : [];
    const options = await generateAuthenticationOptions({
      rpID: publicUrl().hostname,
      timeout: TIME_TO_ANSWER,
      userVerification: "required",
      allowCredentials: known.map(toDescriptor),
    });
    this.remember(options.challenge, question);
    return options;
  }

  /** `actorId` is who it is for: the question was about them. */
  async checkNew(
    { to, link }: { to: ToMake["to"]; link?: string },
    given: NewPasskey,
    userAgent: string,
  ): Promise<{ actorId: string; made: CheckedPasskey }> {
    const { challenge, question } = this.take(given.response.clientDataJSON);
    if (question?.to !== to || (question.to !== "add" && question.tokenHash !== link)) {
      throw new BadRequestException(DID_NOT_WORK);
    }
    const { registrationInfo } = await verifyRegistrationResponse({
      response: given as RegistrationResponseJSON,
      expectedChallenge: challenge,
      expectedOrigin: publicUrl().origin,
      expectedRPID: publicUrl().hostname,
      requireUserVerification: true,
    }).catch(refuse);
    if (!registrationInfo) throw new BadRequestException(DID_NOT_WORK);
    const { credential, credentialBackedUp } = registrationInfo;
    return {
      actorId: question.actorId,
      made: {
        id: randomUUID(),
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        transports: given.response.transports ?? [],
        userAgent: userAgent.slice(0, 300),
        synced: credentialBackedUp,
      },
    };
  }

  /** Whose passkey was used. It only counts once `use` has noted it. */
  async checkKnown(given: UsedPasskey, to: ToUse["to"], actorId?: string): Promise<UsedRow> {
    const { challenge, question } = this.take(given.response.clientDataJSON);
    const [found] = await this.db
      .select({ passkey })
      .from(passkey)
      .innerJoin(actor, eq(actor.id, passkey.actorId))
      .where(and(eq(passkey.credentialId, given.id), isNull(actor.disabledAt)));
    const known = found?.passkey;
    const isTheirs = question && (!("actorId" in question) || question.actorId === known?.actorId);
    if (!known || question?.to !== to || !isTheirs || (actorId && actorId !== known.actorId)) {
      throw new BadRequestException(DID_NOT_WORK);
    }
    const { userHandle } = given.response;
    if (userHandle && Buffer.from(userHandle, "base64url").toString() !== known.actorId) {
      throw new BadRequestException(DID_NOT_WORK);
    }
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response: given as Parameters<typeof verifyAuthenticationResponse>[0]["response"],
      expectedChallenge: challenge,
      expectedOrigin: publicUrl().origin,
      expectedRPID: publicUrl().hostname,
      credential: {
        id: known.credentialId,
        publicKey: new Uint8Array(known.publicKey),
        counter: known.counter,
      },
      requireUserVerification: true,
    }).catch(refuse);
    if (!verified) throw new BadRequestException(DID_NOT_WORK);
    const { newCounter, credentialBackedUp } = authenticationInfo;
    return {
      id: known.id,
      actorId: known.actorId,
      counter: newCounter,
      synced: credentialBackedUp,
    };
  }

  of(actorId: string): Promise<Row[]> {
    return this.db
      .select()
      .from(passkey)
      .where(eq(passkey.actorId, actorId))
      .orderBy(passkey.createdAt);
  }

  private remember(challenge: string, question: Question) {
    const now = Date.now();
    // They all last equally long, so the oldest are in front.
    for (const [key, { until }] of this.open) {
      if (until > now && this.open.size < MAX_OPEN) break;
      this.open.delete(key);
    }
    this.open.set(challenge, { question, until: now + TIME_TO_ANSWER });
  }

  /** Every question is answered once, whether the answer was right or not. */
  private take(clientDataJSON: string) {
    const challenge = challengeIn(clientDataJSON);
    const found = this.open.get(challenge);
    this.open.delete(challenge);
    return { challenge, question: found && found.until > Date.now() ? found.question : undefined };
  }
}

export interface UsedRow {
  id: string;
  actorId: string;
  counter: number;
  synced: boolean;
}

/** Notes that a passkey was used. False if it was removed meanwhile, so call it with the account locked. */
export async function notePasskeyUse(tx: Transaction, { id, counter, synced }: UsedRow) {
  const used = await tx
    .update(passkey)
    .set({ counter, synced, lastUsedAt: sql`now()` })
    .where(eq(passkey.id, id))
    .returning({ id: passkey.id });
  return used.length > 0;
}

export async function storePasskey(tx: Transaction, actorId: string, made: CheckedPasskey) {
  const stored = await tx
    .insert(passkey)
    .values({ ...made, actorId })
    .onConflictDoNothing()
    .returning({ id: passkey.id });
  if (!stored.length) throw new ConflictException("This passkey is in use already");
}

const toDescriptor = ({ credentialId, transports }: Row) => ({ id: credentialId, transports });

/** The library explains what was wrong. That helps attackers more than people. */
const refuse = (): never => {
  throw new BadRequestException(DID_NOT_WORK);
};

function challengeIn(clientDataJSON: string): string {
  try {
    const { challenge } = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString());
    return String(challenge);
  } catch {
    return refuse();
  }
}
