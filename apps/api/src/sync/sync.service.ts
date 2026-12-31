import { isDeepStrictEqual } from "node:util";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  BODY_FIELD,
  combine,
  type EditMutation,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityVersion,
  entityDefinitions,
  hasBody,
  isQuiet,
  keepProgress,
  type Mutation,
  type MutationResult,
  missingFor,
  modernize,
  type Origin,
  type PullResponse,
  parseMutation,
  RUN_DAYS,
  TRASH_DAYS,
  type VersionChanges,
  withClosing,
} from "@unite/contracts";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { Subject } from "rxjs";
import { encodeStateAsUpdate } from "yjs";
import { ZodError, z } from "zod";
import { ActorsService } from "../actors/actors.service.js";
import {
  checkAssignee,
  keepAssignee,
  noteAssignment,
  noteMention,
} from "../agents/note-request.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  actor,
  agentRequest,
  entity,
  entityVersion,
  erased,
  feedState,
  invoice,
  lineItem,
  mutation,
  notification,
  withdrawn,
} from "../database/schema.js";
import { isValidUpdate, loadBody, readBlocks, removesText } from "../documents/body.js";
import {
  type Block,
  contentOf,
  copyContent,
  replaceBlocks,
  toBlocks,
} from "../documents/body-editor.js";
import { notify } from "../notifications/notify.js";
import { checkTemplates, settleAsset } from "./assets.js";
import {
  checkAutomation,
  checkFile,
  checkNewAutomation,
  checkQuestion,
  checkSaid,
  checkWords,
  followQuestion,
  noteActivation,
  noteCues,
  noteRun,
  OPEN,
  takeBackRun,
} from "./automations.js";
import {
  appendUpdate,
  authorsOf,
  currentBody,
  noteAuthor,
  toEdits,
  updatesAfter,
} from "./bodies.js";
import { checkCategory, complete, keepProject, tidy, whyNotInside } from "./completion.js";
import * as conversations from "./conversations.js";
import { datesAfter, datesOfNew, type Moments } from "./dates.js";
import {
  checkLinks,
  eraseTree,
  releaseContent,
  restoreTree,
  trashedWholeOf,
  trashTree,
  trashWith,
} from "./deletion.js";
import { type EntityRow, readData, toEntities, updateData } from "./entity-tables.js";
import { lockFeed, nextSeq } from "./feed.js";
import { addChange, compareVersions, joins, type VersionRow } from "./history.js";
import { insertEntity } from "./insert.js";
import { checkInvoiceCanGo, checkLineItem, isIssued, settleInvoice } from "./invoices.js";
import { followMentions, mentionsIn } from "./mentions.js";
import { checkOrigin, isAccepted, originChanges } from "./origin.js";
import { type ProposalBefore, proposalBehind, versionAfter } from "./proposals.js";
import { followRhythm } from "./recurring.js";
import { Rejection } from "./rejection.js";
import { audienceOf, isVisibleTo, withdrawnFrom } from "./visibility.js";

const PAGE_SIZE = 1_000;
const REMOVED_AT_ONCE = 200;
const PAGE_TEXT_LENGTH = 4_000_000;
const FOREIGN_KEY_VIOLATION = "23503";
/** Postgres error classes for values it cannot store and for broken rules. */
const BAD_DATA = /^2[23]/;

@Injectable()
export class SyncService {
  private readonly changed = new Subject<void>();
  /** Batches that are being applied right now, one mutation after the other. */
  private readonly running = new Set<Promise<unknown>>();
  /** Emits after every committed batch of changes. */
  readonly changes = this.changed.asObservable();

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
  ) {}

  /** The only way anything is written, whether it comes from a browser or an agent. */
  async push(actorId: string, mutations: { id: string }[]): Promise<MutationResult[]> {
    const batch = this.applyAll(actorId, mutations);
    this.running.add(batch);
    try {
      return await batch;
    } finally {
      this.running.delete(batch);
    }
  }

  /** Waits until everything that is being sent at this moment is there, whether it was accepted or not. */
  async whole() {
    await Promise.allSettled(this.running);
  }

  private async applyAll(actorId: string, mutations: { id: string }[]) {
    const results: MutationResult[] = [];
    const author = await this.actors.find(actorId);
    if (!author) throw new Error(`There is no actor ${actorId}`);
    try {
      for (const input of mutations) results.push(await this.apply(author, input));
    } finally {
      if (results.length) this.changed.next();
    }
    return results;
  }

  /** Tells clients to look again, for example because there is a new member. */
  announce() {
    this.changed.next();
  }

  /**
   * Sends entities to every client again after something the server knows about them has changed: what
   * is in a file, or how far an agent has got. This is not an edit, so the history does not list it.
   */
  async refresh(entityIds: string[]) {
    if (!entityIds.length) return;
    await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      await tx.update(entity).set({ seq: nextSeq }).where(inArray(entity.id, entityIds));
    });
    this.changed.next();
  }

  /**
   * Puts text that was stored elsewhere in front of what is in the body, also in the trash. Nobody has
   * written it just now, so it is no edit. `done` belongs to the same transaction, so that it happens once.
   */
  async adoptText(entityId: string, blocks: Block[], done: (tx: Transaction) => Promise<unknown>) {
    await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      await done(tx);
      const doc = await currentBody(tx, entityId);
      const written = readBlocks(doc).some(({ runs }) => runs.length) ? toBlocks(doc) : [];
      const update = replaceBlocks(doc, [...blocks, ...written]);
      const [moved] = await tx
        .update(entity)
        .set({ seq: nextSeq })
        .where(eq(entity.id, entityId))
        .returning();
      if (!moved) return;
      await noteAuthor(tx, entityId, moved.updatedBy, update);
      await appendUpdate(tx, entityId, moved.seq, update);
    });
    this.changed.next();
  }

  /**
   * Puts everything that came with an import into the trash, and nothing else: what others have added to
   * it since stays, unless it is a part of it, such as a comment. Returns how many records that were.
   */
  async removeImport(author: Actor, importId: string): Promise<number> {
    let count = 0;
    // What only somebody else can delete, such as their automation, also stays when an import is taken back.
    const kept: string[] = [];
    for (;;) {
      const removed = await this.db.transaction(async (tx) => {
        await lockFeed(tx);
        const rows = await tx
          .select()
          .from(entity)
          .where(
            and(
              eq(entity.importId, importId),
              isNull(entity.deletedAt),
              isVisibleTo(author),
              kept.length ? notInArray(entity.id, kept) : undefined,
              // What was issued since has to be kept.
              notInArray(entity.id, issuedInvoices(tx)),
              notInArray(entity.id, issuedItems(tx)),
            ),
          )
          // Whoever leaves a conversation cannot see the rest of it any more, so people go last.
          .orderBy(desc(eq(entity.type, "conversation")), asc(eq(entity.type, "participant")))
          .limit(REMOVED_AT_ONCE);
        for (const { id } of rows) {
          // It may have gone together with one before it.
          const [row] = await tx.select().from(entity).where(eq(entity.id, id));
          const data = row && (await readData(tx, row.type, [id])).get(id);
          if (!row || !data || row.deletedAt) continue;
          try {
            await this.checkRemoval(tx, author, row, data);
          } catch (error) {
            if (!(error instanceof Rejection)) throw error;
            kept.push(id);
            continue;
          }
          await this.trash(tx, author.id, row, data, importId);
        }
        return rows.length;
      });
      count += removed;
      if (removed) this.changed.next();
      if (removed < REMOVED_AT_ONCE) return count - kept.length;
    }
  }

  /** Whoever no longer takes part in a conversation also loses the copy of it. */
  private async trash(
    tx: Transaction,
    actorId: string,
    row: EntityRow,
    data: EntityData,
    importId?: string,
  ) {
    checkInvoiceCanGo(row.type, data);
    await checkLineItem(tx, row.type, data);
    await trashTree(tx, row.id, importId);
    await this.record(tx, actorId, row, { operation: "delete", data, fields: [] });
    if (isParticipation(row, data)) await conversations.left(tx, data);
    if (row.type === "task") await followQuestion(tx, row.id, false, false);
  }

  /** Gives up content that no file has. See `releaseContent`. */
  async release(hash: string) {
    await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      await releaseContent(tx, hash);
    });
  }

  /** Erases what has been in the trash for too long, one at a time. Returns false if there is none. */
  async eraseExpired(): Promise<boolean> {
    const found = await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      const old = sql`now() - make_interval(days => ${TRASH_DAYS})`;
      const [expired] = await tx
        .select()
        .from(entity)
        .where(
          or(
            // What was deleted together goes together.
            and(lt(entity.deletedAt, old), isNull(entity.deletedWith)),
            and(
              eq(entity.type, "notification"),
              lt(entity.updatedAt, old),
              inArray(
                entity.id,
                tx
                  .select({ id: notification.id })
                  .from(notification)
                  .where(eq(notification.done, true)),
              ),
            ),
            and(
              eq(entity.type, "run"),
              lt(entity.updatedAt, sql`now() - make_interval(days => ${RUN_DAYS})`),
              notInArray(
                entity.id,
                tx
                  .select({ id: agentRequest.entityId })
                  .from(agentRequest)
                  .where(inArray(agentRequest.state, [...OPEN])),
              ),
            ),
          ),
        )
        .limit(1);
      if (expired) await eraseTree(tx, expired);
      return Boolean(expired);
    });
    if (found) this.changed.next();
    return found;
  }

  async pull(reader: Actor, cursor: number, epoch: string | undefined): Promise<PullResponse> {
    const actors = await this.actors.list();
    return this.db.transaction(
      async (tx) => {
        const [state] = await tx
          .select({
            epoch: feedState.epoch,
            head: sql<number>`greatest(
              (select coalesce(max(${entity.seq}), 0) from ${entity}),
              (select coalesce(max(${erased.seq}), 0) from ${erased}),
              (select coalesce(max(${withdrawn.seq}), 0) from ${withdrawn})
            )`.mapWith(Number),
          })
          .from(feedState);
        if (!state) throw new Error("Database is not migrated");

        const reset = cursor > 0 && (epoch !== state.epoch || cursor > state.head);
        const from = reset ? 0 : cursor;
        const rows = await tx
          .select()
          .from(entity)
          .where(and(gt(entity.seq, from), isVisibleTo(reader)))
          .orderBy(asc(entity.seq))
          .limit(PAGE_SIZE);
        const updates = await updatesAfter(tx, from, state.head);
        // Entities and their text share one sequence. The page ends where both are complete.
        const lastRow = rows.length === PAGE_SIZE ? rows.at(-1) : undefined;
        const entities = await toEntities(tx, rows);
        // Files bring their text along, so a page can get too large before it has all its rows.
        const fitting = countFitting(entities);
        const lastFitting = fitting < rows.length ? rows[fitting - 1] : lastRow;
        const end = Math.min(lastFitting?.seq ?? state.head, updates.completeTo);
        // A device that starts from nothing has nothing to forget.
        const gone = from
          ? await tx
              .select({ id: erased.id })
              .from(erased)
              .where(and(gt(erased.seq, from), lte(erased.seq, end)))
          : [];
        return {
          epoch: state.epoch,
          reset,
          cursor: end,
          more: end < state.head,
          entities: entities.filter((_, index) => (rows[index] as EntityRow).seq <= end),
          erased: [
            ...gone.map(({ id }) => id),
            ...(from ? await withdrawnFrom(tx, reader, from, end) : []),
          ],
          edits: toEdits(updates.rows.filter(({ seq }) => seq <= end)),
          actors,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async history(reader: Actor, entityId: string): Promise<EntityVersion[]> {
    const rows = await this.db
      .select()
      .from(entityVersion)
      .innerJoin(entity, eq(entity.id, entityVersion.entityId))
      .where(this.readable(reader, entityId))
      .orderBy(desc(entityVersion.version));
    const versions = rows.map((row) => row.entity_version);
    return versions.map(({ version, operation, changes, startedAt, endedAt, data }) => ({
      version,
      operation,
      changes,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      data,
    }));
  }

  /** What a version changed compared to the one before. */
  async changesIn(
    reader: Actor,
    entityId: string,
    version: number,
  ): Promise<VersionChanges | undefined> {
    return this.db.transaction(
      async (tx) => {
        const found = await tx
          .select()
          .from(entityVersion)
          .innerJoin(entity, eq(entity.id, entityVersion.entityId))
          .where(
            and(
              this.readable(reader, entityId),
              inArray(entityVersion.version, [version - 1, version]),
            ),
          );
        const rows = found.map((row) => row.entity_version);
        const state = async (row: VersionRow) => ({
          data: row.data,
          body: await this.bodyAt(tx, row),
        });
        const after = rows.find((row) => row.version === version);
        const before = rows.find((row) => row.version === version - 1);
        if (!after) return undefined;
        return compareVersions(
          before && (await state(before)),
          await state(after),
          await authorsOf(tx, entityId),
        );
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  /** Notifications have no history: nothing in them is worth going back to. */
  private readable(reader: Actor, entityId: string) {
    return and(
      eq(entityVersion.entityId, entityId),
      ne(entity.type, "notification"),
      isVisibleTo(reader),
    );
  }

  private apply(author: Actor, input: { id: string }): Promise<MutationResult> {
    return this.db.transaction(async (tx) => {
      await lockFeed(tx);

      const [handled] = await tx.select().from(mutation).where(eq(mutation.id, input.id));
      const rejection = handled ? handled.rejection : await this.attempt(tx, author, input);
      // Edits come by the thousand and are recognized by their content instead.
      const isEdit = "op" in input && input.op === "edit";
      if (!handled && !isEdit)
        await tx.insert(mutation).values({ id: input.id, actorId: author.id, rejection });

      return rejection === null
        ? { id: input.id, status: "applied" }
        : { id: input.id, status: "rejected", reason: rejection };
    });
  }

  /** Returns why the mutation was rejected, or null. Other errors are temporary and propagate. */
  private async attempt(tx: Transaction, author: Actor, input: unknown): Promise<string | null> {
    try {
      const parsed = parseMutation(input);
      // A savepoint, so that a rejected mutation leaves nothing behind.
      await tx.transaction(async (savepoint) => {
        const about = await proposalBehind(savepoint, parsed);
        await this.execute(savepoint, author, parsed);
        if (about) await this.countVersion(savepoint, author.id, about, parsed);
      });
      return null;
    } catch (error) {
      if (error instanceof Rejection) return error.message;
      if (error instanceof ZodError) return z.prettifyError(error);
      const code = databaseErrorOf(error);
      if (code === FOREIGN_KEY_VIOLATION) return "A linked record does not exist";
      // It will not get better by trying again, and everything behind it would have to wait for ever.
      if (code && BAD_DATA.test(code)) {
        console.error("A change was refused by the database:", error);
        return "This cannot be stored";
      }
      throw error;
    }
  }

  /** A proposal that was sent and is changed is another version of it, see `proposals.ts`. */
  private async countVersion(
    tx: Transaction,
    actorId: string,
    about: ProposalBefore,
    change: Mutation,
  ) {
    const isNews = !("dates" in change && change.dates);
    const next = await versionAfter(tx, about, isNews);
    if (!next) return;
    const { current, data, fields } = next;
    await updateData(tx, "proposal", current.id, data);
    // What was dated by hand keeps its day.
    const dates = isNews ? undefined : current;
    await this.record(tx, actorId, current, {
      operation: "update",
      data,
      fields,
      ...(dates && { dates }),
    });
  }

  private async execute(tx: Transaction, author: Actor, change: Mutation) {
    if (change.op === "create") return this.create(tx, author, change);
    const actorId = author.id;

    const [current] = await tx
      .select()
      .from(entity)
      .where(and(eq(entity.id, change.entityId), isVisibleTo(author)));
    if (!current) {
      const [gone] = await tx.select().from(erased).where(eq(erased.id, change.entityId));
      if (!gone) throw new Rejection("The record does not exist");
      if (change.op === "erase" || change.op === "delete") return;
      throw new Rejection("The record was deleted for good");
    }
    const before = (await readData(tx, current.type, [current.id])).get(current.id);
    if (current.type !== change.type || !before) throw new Rejection("The record does not exist");
    if (current.type === "notification" && change.op !== "update") {
      throw new Rejection("The inbox can only be ticked off");
    }
    if (current.type === "settings" && (change.op === "delete" || change.op === "erase")) {
      throw new Rejection("The settings cannot be deleted");
    }

    if (change.op === "erase") {
      if (!current.deletedAt) throw new Rejection("Only what is in the trash can be erased");
      await this.checkRemoval(tx, author, current, before);
      await eraseTree(tx, current);
      // Until now, they would have come back together with the conversation.
      if (isParticipation(current, before) && current.deletedWith) {
        await conversations.left(tx, before);
      }
      return;
    }
    if (change.op === "edit") {
      await checkAutomation(tx, author, current, before);
      if (current.type === "task") await checkWords(tx, author, current.id);
      return this.edit(tx, author, current, before, change);
    }
    if (change.op === "restore") {
      return this.restore(tx, author, current, before, change.version, change.importId);
    }
    if (change.op === "delete") {
      if (current.deletedAt) return;
      if ("kind" in before && before.kind === "mentioned") {
        throw new Rejection("This follows from the text. It goes when the mention there goes");
      }
      await this.checkRemoval(tx, author, current, before);
      if (current.type === "run") await takeBackRun(tx, current.id);
      return this.trash(tx, actorId, current, before);
    }

    if (current.deletedAt) throw new Rejection("The record was deleted");
    if (isParticipation(current, before) && "readAt" in change.data) {
      await conversations.checkReader(tx, actorId, before);
    }
    if (current.type === "message") await conversations.checkAuthor(tx, actorId, current);
    const checked = await checkLinks(tx, author, change.type, change.data as EntityData);
    const combined = combine(change.type, before, checked, isoNow());
    const reason = await whyNotInside(tx, current.id, combined);
    if (reason) throw new Rejection(reason);
    const placed = await keepProject(tx, combined, before, change.data);
    let data = await tidy(tx, placed, before);
    if (change.type === "invoice") {
      data = await settleInvoice(
        tx,
        author,
        current.id,
        data as Invoice,
        before as Invoice,
        change.data,
      );
    }
    data = await settleAsset(tx, change.type, current.id, data, before);
    if (change.type === "settings") await checkTemplates(tx, data as EntityDataByType["settings"]);
    await checkLineItem(tx, change.type, data);
    await checkCategory(tx, change.type, data);
    const missing = missingFor(change.type, data, before);
    if (missing) throw new Rejection(missing.message);
    if (!(await isAccepted(tx, current.id, change.type, data, before))) {
      throw new Rejection("An accepted idea leads somewhere: connect it with a project or a task");
    }
    await this.checkAudience(tx, author, current, data);
    await checkAutomation(tx, author, current, before, data);
    if (current.type === "file") await checkFile(tx, author, before, data);
    if (current.type === "task") {
      await checkAssignee(tx, author, data, before);
      await checkQuestion(tx, author, current.id, data as Task, before as Task);
    }
    const fields = changedFields(before, data);
    await this.checkAnswer(tx, author, current, data, fields);
    const dates = datesAfter(current, change.dates, new Date(), fields.length > 0);
    if (change.dates) fields.push(...correctedDates(current, dates, fields.length > 0));
    await checkOrigin(tx, current.id, change.origin);
    const origin = originChanges(current, change.origin);
    fields.push(...Object.keys(origin));
    if (!fields.length) return;
    await updateData(tx, change.type, change.entityId, data);
    await this.record(tx, actorId, current, { operation: "update", data, fields, dates, origin });
    // A date of its own means that it comes from elsewhere, which is not news.
    await this.tellOthers(tx, actorId, change, data, before, Boolean(change.dates?.updatedAt));
    if (current.type === "task") await this.followTask(tx, actorId, current, data, before);
    if (current.type === "automation") await noteActivation(tx, current.id, data, before);
  }

  /** Nobody takes away what the Claude of somebody else goes by. */
  private async checkRemoval(tx: Transaction, author: Actor, current: EntityRow, data: EntityData) {
    await checkAutomation(tx, author, current, data, undefined, true);
    if (current.type === "file") await checkFile(tx, author, data);
    if (current.type === "comment") {
      await checkSaid(tx, author, current.id, data as EntityDataByType["comment"]);
    }
  }

  /** What Claude will read as the answer of its person. */
  private async checkAnswer(
    tx: Transaction,
    author: Actor,
    { id, type }: EntityRow,
    data: EntityData,
    fields: readonly string[],
  ) {
    if (type === "task" && (fields.includes("title") || fields.includes(BODY_FIELD))) {
      await checkWords(tx, author, id);
    }
    if (type === "comment" && (fields.includes("body") || fields.includes("targetId"))) {
      await checkWords(tx, author, (data as EntityDataByType["comment"]).targetId);
    }
  }

  /** What follows from whether a task is done. */
  private async followTask(
    tx: Transaction,
    actorId: string,
    current: EntityRow,
    data: EntityData,
    before: EntityData,
  ) {
    await followRhythm(tx, actorId, current, data as Task, before as Task);
    const { status } = data as Task;
    if (status !== (before as Task).status || current.deletedAt) {
      await followQuestion(tx, current.id, status === "done");
    }
  }

  /** What was said in private must not get out by hanging it on something else, nor the reverse. */
  private async checkAudience(
    tx: Transaction,
    author: Actor,
    current: EntityRow,
    data: EntityData,
  ) {
    if (current.type !== "file") return;
    const audience = await audienceOf(tx, current.type, current.id, data, author);
    const isAlone = "targetId" in data && data.targetId === null;
    if (!isAlone && audience !== current.audience) {
      throw new Rejection("A file cannot move in or out of a conversation. Add it again there");
    }
  }

  private async tellOthers(
    tx: Transaction,
    actorId: string,
    { type, entityId }: Pick<Mutation, "type" | "entityId">,
    data: EntityData,
    before?: EntityData,
    isQuiet = false,
  ) {
    if (type === "task") await noteAssignment(tx, actorId, entityId, data, before, isQuiet);
    if (isQuiet) return;
    await noteCues(tx, actorId, entityId, type, data, before);
    if (type === "comment" || type === "message") await noteMention(tx, actorId, entityId, data);
    await notify(tx, actorId, type, entityId, data, before);
  }

  /** Writing in something that was deleted meanwhile brings it back, so that no text is lost. */
  private async edit(
    tx: Transaction,
    author: Actor,
    current: EntityRow,
    data: EntityData,
    change: EditMutation,
  ) {
    const actorId = author.id;
    const body = Buffer.from(change.update, "base64");
    if (!isValidUpdate(body)) throw new Rejection("The text is damaged");
    if (!(await noteAuthor(tx, current.id, actorId, body))) return;
    const operation = current.deletedAt ? "restore" : "update";
    const mentioned = await mentionsIn(tx, current, body);
    if (current.deletedAt) {
      await this.bringBack(tx, author, current);
      if (current.type === "automation") await noteActivation(tx, current.id, data);
    }
    await this.record(tx, actorId, current, {
      operation,
      data,
      fields: [BODY_FIELD],
      body,
      dates: datesAfter(current, change.dates, new Date(), true),
    });
    if (mentioned) {
      const isNews = !change.dates?.updatedAt;
      await followMentions(tx, actorId, current.id, mentioned, isNews);
    }
  }

  private async restore(
    tx: Transaction,
    author: Actor,
    current: EntityRow,
    before: EntityData,
    version: number,
    importId?: string,
  ) {
    const actorId = author.id;
    const [target] = await tx
      .select()
      .from(entityVersion)
      .where(and(eq(entityVersion.entityId, current.id), eq(entityVersion.version, version)));
    if (!target) throw new Rejection("This version does not exist");
    if (isIssued(current.type, before) && version !== current.version)
      throw new Rejection("An issued invoice stays as it is");

    // It may have pointed to something back then that is gone now.
    let old = keepProgress(modernize(current.type, target.data, before), before);
    // What it was inside of back then may be inside it now. Its text matters more than its place.
    if ("parentId" in before && (await whyNotInside(tx, current.id, old))) {
      old = { ...old, parentId: before.parentId } as EntityData;
    }
    if (current.type === "task") old = await keepAssignee(tx, author, old, before);
    const then = await checkLinks(tx, author, current.type, old);
    const tidied = await tidy(tx, withClosing(current.type, then, isoNow()), before);
    const data = await settleAsset(tx, current.type, current.id, tidied, before, true);
    await this.checkAudience(tx, author, current, data);
    await checkAutomation(tx, author, current, before, data);
    if (current.type === "file") await checkFile(tx, author, before, data);
    if (current.type === "comment") {
      await checkSaid(tx, author, current.id, before as EntityDataByType["comment"]);
    }
    if (current.type === "task") {
      await checkQuestion(tx, author, current.id, data as Task, before as Task);
    }
    await checkLineItem(tx, current.type, data);
    await checkCategory(tx, current.type, data);
    const fields = changedFields(before, data);
    if (current.type === "message" && fields.length) {
      await conversations.checkAuthor(tx, actorId, current);
    }
    let body: Buffer | undefined;
    if (hasBody(current.type) && version !== current.version) {
      const then = await this.bodyAt(tx, target);
      const doc = await currentBody(tx, current.id);
      if (!isDeepStrictEqual(contentOf(doc, current.type), contentOf(then, current.type))) {
        body = Buffer.from(copyContent(doc, then, current.type));
        await noteAuthor(tx, current.id, actorId, body);
        fields.push(BODY_FIELD);
      }
    }
    if (!fields.length && !current.deletedAt) return;
    await this.checkAnswer(tx, author, current, data, fields);
    const isBack = current.deletedAt && isParticipation(current, data);
    if (isBack && (await conversations.isIn(tx, data, current.id))) {
      throw new Rejection("They take part already");
    }
    if (current.deletedAt) await this.bringBack(tx, author, current);
    await updateData(tx, current.type, current.id, data);
    const mentioned = body && (await mentionsIn(tx, current, body));
    const origin = importId ? { importId } : {};
    await this.record(tx, actorId, current, { operation: "restore", data, fields, body, origin });
    if (current.type === "task") await this.followTask(tx, actorId, current, data, before);
    if (current.type === "automation") {
      await noteActivation(tx, current.id, data, current.deletedAt ? undefined : before);
    }
    // Whoever was named back then has heard of it.
    if (mentioned) await followMentions(tx, actorId, current.id, mentioned, false);
    if (isBack) await conversations.joined(tx, data);
  }

  /** Takes out of the trash what an entity needs, and what went there with it. */
  private async bringBack(tx: Transaction, author: Actor, current: EntityRow) {
    for (;;) {
      const whole = await trashedWholeOf(tx, current);
      if (!whole) break;
      const data = (await readData(tx, whole.type, [whole.id])).get(whole.id);
      if (!data) throw new Error(`Entity ${whole.id} has no ${whole.type} row`);
      // A comment brings back what it is about, and that may be for somebody else to decide.
      await checkAutomation(tx, author, whole, data, data);
      await this.bringBack(tx, author, whole);
      if (whole.type === "automation") await noteActivation(tx, whole.id, data);
      await this.record(tx, author.id, whole, { operation: "restore", data, fields: [] });
    }
    await restoreTree(tx, current);
  }

  private async create(
    tx: Transaction,
    author: Actor,
    change: Extract<Mutation, { op: "create" }>,
  ) {
    const { type, entityId: id } = change;
    const actorId = author.id;
    if (type === "notification" || type === "settings")
      throw new Rejection("Only the server creates these");
    const [gone] = await tx.select().from(erased).where(eq(erased.id, id));
    if (gone) throw new Rejection("The record was deleted for good");
    // The id of a member is the audience of what only they can see. A conversation with it would open all of that.
    const [member] = await tx.select({ id: actor.id }).from(actor).where(eq(actor.id, id));
    if (member) throw new Rejection("A record with this id already exists");
    const given = { ...entityDefinitions[type].defaults, ...change.data } as EntityData;
    const dates = datesOfNew(change.dates, new Date());
    // Unless somebody says otherwise, what is finished was finished with its last change.
    const isDated = "closedAt" in change.data && change.data.closedAt;
    const closedAt = isDated ? isoNow() : dates.updatedAt.toISOString();
    const linked = await checkLinks(tx, author, type, withClosing(type, given, closedAt));
    const tidied = await tidy(tx, linked);
    if (type === "task") await checkAssignee(tx, author, tidied);
    if (type === "participant" && !(await conversations.mayJoin(tx, id, tidied as Participation)))
      return;
    const data = await settleAsset(tx, type, id, await complete(tx, type, change.data, tidied));
    const { origin } = change;
    // What comes from elsewhere is not news: an import must not fill every inbox or wake every agent.
    const isNews = !change.dates?.createdAt && !origin?.createdById && !origin?.importId;
    const isOld = !isNews && type === "task" && "closedAt" in data && data.closedAt !== null;
    await checkLineItem(tx, type, data);
    await checkCategory(tx, type, data);
    const missing = isOld ? undefined : missingFor(type, data);
    if (missing) throw new Rejection(missing.message);
    if (isNews && !(await isAccepted(tx, id, type, data))) {
      throw new Rejection("An idea can be accepted once it is connected with a project or a task");
    }
    const audience = await audienceOf(tx, type, id, data, author);
    if (audience && origin?.createdById && type !== "view") {
      throw new Rejection("In a conversation, everybody speaks for themselves");
    }
    await checkOrigin(tx, id, origin, author);
    await checkNewAutomation(tx, author, type, data, isNews, origin?.createdById);
    if (type === "file") await checkFile(tx, author, data);
    const isNew = await insertEntity(tx, actorId, type, id, data, audience, dates, origin);
    if (!isNew) throw new Rejection("A record with this id already exists");
    // Whoever wrote this did not know yet. It is kept, and comes back together with the other one.
    const whole = await trashedWholeOf(tx, { id, type });
    if (whole) await trashWith(tx, id, whole);
    else if (isNews) await this.tellOthers(tx, actorId, change, data);
    if (type === "automation") await noteActivation(tx, id, data);
    if (type === "run") await noteRun(tx, actorId, id);
    if (type === "conversation") await conversations.open(tx, author, id);
    if (type === "participant") await conversations.joined(tx, data as Participation);
  }

  /** Notes a change in the feed and in the history, in the newest entry if it belongs there. */
  private async record(tx: Transaction, actorId: string, current: EntityRow, change: Change) {
    const { operation, data, fields, body } = change;
    const now = new Date();
    const dates = change.dates ?? datesAfter(current, undefined, now, true);
    const latest = and(
      eq(entityVersion.entityId, current.id),
      eq(entityVersion.version, current.version),
    );
    const [entry] = await tx.select().from(entityVersion).where(latest);
    if (!entry) throw new Error(`Entity ${current.id} has no version ${current.version}`);

    if (operation === "update" && isQuiet(current.type, fields)) {
      await tx.update(entityVersion).set({ data }).where(latest);
      await tx.update(entity).set({ seq: nextSeq }).where(eq(entity.id, current.id));
      return;
    }

    const joined = operation === "update" && joins(entry, actorId, fields, now);
    const version = joined ? current.version : current.version + 1;
    if (joined) {
      const changes = addChange(entry.changes, actorId, fields);
      await tx.update(entityVersion).set({ changes, endedAt: now, data }).where(latest);
    } else {
      if (hasBody(current.type)) {
        // From now on the current text moves on, so this entry needs its own copy.
        const finished = Buffer.from(encodeStateAsUpdate(await currentBody(tx, current.id)));
        await tx.update(entityVersion).set({ body: finished }).where(latest);
      }
      await tx.insert(entityVersion).values({
        entityId: current.id,
        version,
        operation,
        changes: [{ actorId, fields }],
        startedAt: now,
        endedAt: now,
        data,
      });
    }

    const [moved] = await tx
      .update(entity)
      .set({
        version,
        seq: nextSeq,
        updatedBy: actorId,
        ...dates,
        ...change.origin,
        deletedAt: operation === "delete" ? now : null,
        deletedWith: null,
      })
      .where(eq(entity.id, current.id))
      .returning({ seq: entity.seq });
    if (!body || !moved) return;
    // Something private that somebody takes out of a recording must not stay anywhere.
    const isFinal = current.type === "transcript" && removesText(body);
    await appendUpdate(tx, current.id, moved.seq, body, isFinal);
  }

  /** The newest version has no copy of the text: it is the current one. */
  private bodyAt(tx: Transaction, { entityId, body }: VersionRow) {
    return body ? loadBody([body]) : currentBody(tx, entityId);
  }
}

interface Change {
  operation: "update" | "delete" | "restore";
  data: EntityData;
  /** Names of the fields that changed. */
  fields: string[];
  /** What was written in the body. */
  body?: Buffer | undefined;
  /** If left out, it was changed now. */
  dates?: Moments;
  origin?: Omit<Origin, "createdById">;
}

type Task = EntityDataByType["task"];
type Invoice = EntityDataByType["invoice"];
type Participation = EntityDataByType["participant"];
const isParticipation = ({ type }: EntityRow, _data: EntityData): _data is Participation =>
  type === "participant";

/** How many of the entities fit into one answer, but at least one. */
function countFitting(entities: Entity[]) {
  let length = 0;
  const end = entities.findIndex(({ content }, index) => {
    length += content?.text.length ?? 0;
    return index > 0 && length > PAGE_TEXT_LENGTH;
  });
  return end === -1 ? entities.length : end;
}

function changedFields(before: EntityData, after: EntityData) {
  const old = new Map(Object.entries(before));
  return Object.entries(after)
    .filter(([field, value]) => !isDeepStrictEqual(old.get(field), value))
    .map(([field]) => field);
}

/** What the history says about dates that were set by hand. */
function correctedDates(before: Moments, after: Moments, isChanged: boolean) {
  const names = isChanged ? (["createdAt"] as const) : (["createdAt", "updatedAt"] as const);
  return names.filter((name) => before[name].getTime() !== after[name].getTime());
}

function databaseErrorOf(error: unknown): string | undefined {
  // Drizzle wraps the driver's error.
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && "code" in cause ? String(cause.code) : undefined;
}

const issuedInvoices = (tx: Transaction) =>
  tx.select({ id: invoice.id }).from(invoice).where(ne(invoice.status, "draft"));
const issuedItems = (tx: Transaction) =>
  tx
    .select({ id: lineItem.id })
    .from(lineItem)
    .where(inArray(lineItem.invoiceId, issuedInvoices(tx)));

const isoNow = () => new Date().toISOString();
