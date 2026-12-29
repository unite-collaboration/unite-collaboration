import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  type AddedVoices,
  type addVoicesSchema,
  MAX_VOICES,
  type ReadVoice,
  type refuseVoiceSchema,
  type SharedVoices,
  type VoiceOwner,
  type VoicePrint,
} from "@unite/contracts";
import type { SQL } from "drizzle-orm";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, contact, sharedVoice, voiceRefusal } from "../database/schema.js";
import { decrypt, encrypt, secretOf } from "../encryption.js";

const VOICES_LOCK = 7_304;
/** One after the other, or a voice could slip in while somebody says no, or while their account is removed. */
export const lockVoices = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(${VOICES_LOCK})`);

/** The voices everybody in the workspace recognizes. What they sound like is only for the apps: no agent and no page shows it. */
@Injectable()
export class VoicesService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  async get(): Promise<SharedVoices> {
    const { id, actorId, contactId, namedById, namedAt } = sharedVoice;
    const voices = await this.db
      .select({ id, actorId, contactId, namedById, namedAt })
      .from(sharedVoice)
      .orderBy(asc(namedAt));
    const refusals = await this.db.select().from(voiceRefusal);
    return {
      voices: voices.map((voice) => ({
        id: voice.id,
        person: ownerOf(voice),
        namedById: voice.namedById,
        namedAt: voice.namedAt.toISOString(),
      })),
      refused: refusals.map(ownerOf),
    };
  }

  async read(ids: string[]): Promise<ReadVoice[]> {
    if (!ids.length) return [];
    const rows = await this.db.select().from(sharedVoice).where(inArray(sharedVoice.id, ids));
    return rows.map(({ id, print }) => ({
      id,
      print: JSON.parse(decrypt(print, secretOf.voice(id))) as VoicePrint,
    }));
  }

  add(namedById: string, voices: z.infer<typeof addVoicesSchema>["voices"]): Promise<AddedVoices> {
    return this.change(async (tx) => {
      const refusals = await tx.select().from(voiceRefusal);
      const refused = new Set(refusals.map((row) => ownerOf(row).id));
      const there = await existing(
        tx,
        voices.map(({ person }) => person),
        isNull(actor.disabledAt),
      );
      // Somebody may have been deleted for good, or have left, while the device was offline.
      const isWelcome = ({ person }: (typeof voices)[number]) =>
        there.has(person.id) && !refused.has(person.id);
      const rejected = voices.filter((voice) => !isWelcome(voice)).map(({ id }) => id);
      const rows = voices.filter(isWelcome).map(({ id, person, print }) => ({
        id,
        print: encrypt(JSON.stringify(print), secretOf.voice(id)),
        namedById,
        ...columnsOf(person),
      }));
      if (!rows.length) return { rejected };
      if ((await tx.$count(sharedVoice)) + rows.length > MAX_VOICES) {
        throw new BadRequestException("There are too many voices");
      }
      await tx.insert(sharedVoice).values(rows).onConflictDoNothing();
      return { rejected };
    });
  }

  /** For everybody: their devices learn of it the next time they ask. */
  async forget(ids: string[]) {
    if (ids.length) await this.db.delete(sharedVoice).where(inArray(sharedVoice.id, ids));
  }

  /** Deletes the voice, and takes none of them any more. */
  async refuse(enteredById: string, { person, isRefused }: z.infer<typeof refuseVoiceSchema>) {
    await this.change(async (tx) => {
      if (!isRefused) {
        await tx.delete(voiceRefusal).where(isOf(voiceRefusal, person));
        return;
      }
      if (!(await existing(tx, [person])).size) throw new NotFoundException();
      await tx
        .insert(voiceRefusal)
        .values({ id: randomUUID(), enteredById, ...columnsOf(person) })
        .onConflictDoNothing();
      await tx.delete(sharedVoice).where(isOf(sharedVoice, person));
    });
  }

  private change<T>(work: (tx: Transaction) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      await lockVoices(tx);
      return work(tx);
    });
  }
}

type OwnerRow = { actorId: string | null; contactId: string | null };
const ownerOf = ({ actorId, contactId }: OwnerRow): VoiceOwner =>
  actorId ? { kind: "member", id: actorId } : { kind: "contact", id: contactId ?? "" };
const columnsOf = ({ kind, id }: VoiceOwner) =>
  kind === "member" ? { actorId: id, contactId: null } : { actorId: null, contactId: id };
const isOf = (table: typeof sharedVoice | typeof voiceRefusal, { kind, id }: VoiceOwner) =>
  eq(kind === "member" ? table.actorId : table.contactId, id);

async function existing(tx: Transaction, people: VoiceOwner[], only?: SQL) {
  const idsOf = (kind: VoiceOwner["kind"]) =>
    people.filter((each) => each.kind === kind).map(({ id }) => id);
  const members = await tx
    .select({ id: actor.id })
    .from(actor)
    .where(and(inArray(actor.id, idsOf("member")), eq(actor.kind, "human"), only));
  const contacts = await tx
    .select({ id: contact.id })
    .from(contact)
    .where(inArray(contact.id, idsOf("contact")));
  return new Set([...members, ...contacts].map(({ id }) => id));
}
