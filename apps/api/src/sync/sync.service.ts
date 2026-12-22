import { isDeepStrictEqual } from "node:util";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  BODY_FIELD,
  type EditMutation,
  type Entity,
  type EntityData,
  type EntityVersion,
  entityDefinitions,
  hasBody,
  type Mutation,
  type MutationResult,
  modernize,
  type PullResponse,
  parseMutation,
  TRASH_DAYS,
  type VersionChanges,
  withClosing,
} from "@unite/contracts";
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { Subject } from "rxjs";
import { encodeStateAsUpdate } from "yjs";
import { ZodError, z } from "zod";
import { ActorsService } from "../actors/actors.service.js";
import { noteRequest } from "../agents/note-request.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  actor,
  entity,
  entityVersion,
  erased,
  feedState,
  mutation,
  notification,
} from "../database/schema.js";
import { isValidUpdate, loadBody } from "../documents/body.js";
import { replaceBlocks, toBlocks } from "../documents/body-editor.js";
import { notify } from "../notifications/notify.js";
import {
  appendUpdate,
  authorsOf,
  currentBody,
  noteAuthor,
  toEdits,
  updatesAfter,
} from "./bodies.js";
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
import { Rejection } from "./rejection.js";

const PAGE_SIZE = 1_000;
const PAGE_TEXT_LENGTH = 4_000_000;
const FOREIGN_KEY_VIOLATION = "23503";
/** Postgres error classes for values it cannot store and for broken rules. */
const BAD_DATA = /^2[23]/;

@Injectable()
export class SyncService {
  private readonly changed = new Subject<void>();
  /** Emits after every committed batch of changes. */
  readonly changes = this.changed.asObservable();

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
  ) {}

  /** The only way anything is written, whether it comes from a browser or an agent. */
  async push(actorId: string, mutations: { id: string }[]): Promise<MutationResult[]> {
    const results: MutationResult[] = [];
    try {
      for (const input of mutations) results.push(await this.apply(actorId, input));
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
              (select coalesce(max(${erased.seq}), 0) from ${erased})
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
          erased: gone.map(({ id }) => id),
          edits: toEdits(updates.rows.filter(({ seq }) => seq <= end)),
          actors,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async history(entityId: string): Promise<EntityVersion[]> {
    const rows = await this.db
      .select()
      .from(entityVersion)
      .innerJoin(entity, eq(entity.id, entityVersion.entityId))
      // Notifications are private.
      .where(and(eq(entityVersion.entityId, entityId), ne(entity.type, "notification")))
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
  async changesIn(entityId: string, version: number): Promise<VersionChanges | undefined> {
    return this.db.transaction(
      async (tx) => {
        const rows = await tx
          .select()
          .from(entityVersion)
          .where(
            and(
              eq(entityVersion.entityId, entityId),
              inArray(entityVersion.version, [version - 1, version]),
            ),
          );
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

  private apply(actorId: string, input: { id: string }): Promise<MutationResult> {
    return this.db.transaction(async (tx) => {
      await lockFeed(tx);

      const [handled] = await tx.select().from(mutation).where(eq(mutation.id, input.id));
      const rejection = handled ? handled.rejection : await this.attempt(tx, actorId, input);
      // Edits come by the thousand and are recognized by their content instead.
      const isEdit = "op" in input && input.op === "edit";
      if (!handled && !isEdit)
        await tx.insert(mutation).values({ id: input.id, actorId, rejection });

      return rejection === null
        ? { id: input.id, status: "applied" }
        : { id: input.id, status: "rejected", reason: rejection };
    });
  }

  /** Returns why the mutation was rejected, or null. Other errors are temporary and propagate. */
  private async attempt(tx: Transaction, actorId: string, input: unknown): Promise<string | null> {
    try {
      const parsed = parseMutation(input);
      // A savepoint, so that a rejected mutation leaves nothing behind.
      await tx.transaction((savepoint) => this.execute(savepoint, actorId, parsed));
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

  private async execute(tx: Transaction, actorId: string, change: Mutation) {
    if (change.op === "create") return this.create(tx, actorId, change);

    const [current] = await tx.select().from(entity).where(eq(entity.id, change.entityId));
    if (!current) {
      const [gone] = await tx.select().from(erased).where(eq(erased.id, change.entityId));
      if (!gone) throw new Rejection("The record does not exist");
      if (change.op === "erase" || change.op === "delete") return;
      throw new Rejection("The record was deleted for good");
    }
    const before = (await readData(tx, current.type, [current.id])).get(current.id);
    if (current.type !== change.type || !before) throw new Rejection("The record does not exist");
    if ("recipientId" in before) await this.checkRecipient(tx, actorId, before.recipientId, change);

    if (change.op === "erase") {
      if (!current.deletedAt) throw new Rejection("Only what is in the trash can be erased");
      return eraseTree(tx, current);
    }
    if (change.op === "edit") return this.edit(tx, actorId, current, before, change);
    if (change.op === "restore") {
      return this.restore(tx, actorId, current, before, change.version);
    }
    if (change.op === "delete") {
      if (current.deletedAt) return;
      await trashTree(tx, current.id);
      return this.record(tx, actorId, current, { operation: "delete", data: before, fields: [] });
    }

    if (current.deletedAt) throw new Rejection("The record was deleted");
    const checked = await checkLinks(tx, change.type, change.data as EntityData);
    const data = withClosing(change.type, { ...before, ...checked } as EntityData, isoNow());
    const fields = changedFields(before, data);
    if (!fields.length) return;
    await updateData(tx, change.type, change.entityId, data);
    await this.record(tx, actorId, current, { operation: "update", data, fields });
    await this.tellOthers(tx, actorId, change, data, before);
  }

  /** People deal with their own inbox, and so may their agent. */
  private async checkRecipient(
    tx: Transaction,
    actorId: string,
    recipientId: string,
    change: Mutation,
  ) {
    const [person] = await tx.select().from(actor).where(eq(actor.id, actorId));
    const isOwn = actorId === recipientId || person?.ownerId === recipientId;
    if (!isOwn || change.op !== "update") throw new Rejection("The record does not exist");
  }

  private async tellOthers(
    tx: Transaction,
    actorId: string,
    { type, entityId }: Pick<Mutation, "type" | "entityId">,
    data: EntityData,
    before?: EntityData,
  ) {
    if (type === "comment") await noteRequest(tx, actorId, entityId, data);
    await notify(tx, actorId, type, entityId, data, before);
  }

  /** Writing in something that was deleted meanwhile brings it back, so that no text is lost. */
  private async edit(
    tx: Transaction,
    actorId: string,
    current: EntityRow,
    data: EntityData,
    change: EditMutation,
  ) {
    const body = Buffer.from(change.update, "base64");
    if (!isValidUpdate(body)) throw new Rejection("The text is damaged");
    if (!(await noteAuthor(tx, current.id, actorId, body))) return;
    const operation = current.deletedAt ? "restore" : "update";
    if (current.deletedAt) await this.bringBack(tx, actorId, current);
    await this.record(tx, actorId, current, { operation, data, fields: [BODY_FIELD], body });
  }

  private async restore(
    tx: Transaction,
    actorId: string,
    current: EntityRow,
    before: EntityData,
    version: number,
  ) {
    const [target] = await tx
      .select()
      .from(entityVersion)
      .where(and(eq(entityVersion.entityId, current.id), eq(entityVersion.version, version)));
    if (!target) throw new Rejection("This version does not exist");

    // It may have pointed to something back then that is gone now.
    const then = await checkLinks(tx, current.type, modernize(current.type, target.data, before));
    const data = withClosing(current.type, then, isoNow());
    const fields = changedFields(before, data);
    let body: Buffer | undefined;
    if (hasBody(current.type) && version !== current.version) {
      const blocks = toBlocks(await this.bodyAt(tx, target));
      const doc = await currentBody(tx, current.id);
      if (!isDeepStrictEqual(toBlocks(doc), blocks)) {
        body = Buffer.from(replaceBlocks(doc, blocks));
        await noteAuthor(tx, current.id, actorId, body);
        fields.push(BODY_FIELD);
      }
    }
    if (!fields.length && !current.deletedAt) return;
    if (current.deletedAt) await this.bringBack(tx, actorId, current);
    await updateData(tx, current.type, current.id, data);
    await this.record(tx, actorId, current, { operation: "restore", data, fields, body });
  }

  /** Takes out of the trash what an entity needs, and what went there with it. */
  private async bringBack(tx: Transaction, actorId: string, current: EntityRow) {
    for (;;) {
      const whole = await trashedWholeOf(tx, current);
      if (!whole) break;
      const data = (await readData(tx, whole.type, [whole.id])).get(whole.id);
      if (!data) throw new Error(`Entity ${whole.id} has no ${whole.type} row`);
      await this.bringBack(tx, actorId, whole);
      await this.record(tx, actorId, whole, { operation: "restore", data, fields: [] });
    }
    await restoreTree(tx, current);
  }

  private async create(
    tx: Transaction,
    actorId: string,
    change: Extract<Mutation, { op: "create" }>,
  ) {
    const { type, entityId: id } = change;
    if (type === "notification") throw new Rejection("Only the server creates these");
    const [gone] = await tx.select().from(erased).where(eq(erased.id, id));
    if (gone) throw new Rejection("The record was deleted for good");
    const complete = { ...entityDefinitions[type].defaults, ...change.data } as EntityData;
    const data = await checkLinks(tx, type, withClosing(type, complete, isoNow()));
    const isNew = await insertEntity(tx, actorId, type, id, data);
    if (!isNew) throw new Rejection("A record with this id already exists");
    // Whoever wrote this did not know yet. It is kept, and comes back together with the other one.
    const whole = await trashedWholeOf(tx, { id, type });
    if (whole) await trashWith(tx, id, whole);
    else await this.tellOthers(tx, actorId, change, data);
  }

  /** Notes a change in the feed and in the history, in the newest entry if it belongs there. */
  private async record(tx: Transaction, actorId: string, current: EntityRow, change: Change) {
    const { operation, data, fields, body } = change;
    const now = new Date();
    const latest = and(
      eq(entityVersion.entityId, current.id),
      eq(entityVersion.version, current.version),
    );
    const [entry] = await tx.select().from(entityVersion).where(latest);
    if (!entry) throw new Error(`Entity ${current.id} has no version ${current.version}`);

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
        updatedAt: now,
        deletedAt: operation === "delete" ? now : null,
        deletedWith: null,
      })
      .where(eq(entity.id, current.id))
      .returning({ seq: entity.seq });
    if (body && moved) await appendUpdate(tx, current.id, moved.seq, body);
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
}

/** Everyone sees everything, except the inbox of others. */
const isVisibleTo = ({ id, ownerId }: Actor) =>
  sql`(${entity.type} <> 'notification' or exists (
    select from ${notification} where ${notification.id} = ${entity.id}
      and ${notification.recipientId} in (${id}, ${ownerId ?? id})))`;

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
    .filter(([field, value]) => old.get(field) !== value)
    .map(([field]) => field);
}

function databaseErrorOf(error: unknown): string | undefined {
  // Drizzle wraps the driver's error.
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && "code" in cause ? String(cause.code) : undefined;
}

const isoNow = () => new Date().toISOString();
