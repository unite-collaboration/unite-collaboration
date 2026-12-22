import { Injectable } from "@nestjs/common";
import {
  type EntityData,
  type EntityVersion,
  entityDefinitions,
  type Mutation,
  type MutationResult,
  type PullResponse,
  parseMutation,
} from "@unite/contracts";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { Subject } from "rxjs";
import { ZodError, z } from "zod";
import { ActorsService } from "../actors/actors.service.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { entity, entityVersion, feedState, mutation } from "../database/schema.js";
import { type EntityRow, insertData, readData, toEntities, updateData } from "./entity-tables.js";

/** Any fixed number: it only has to differ from other advisory locks in this database. */
const WRITE_LOCK = 7_302;
const PAGE_SIZE = 1_000;
const FOREIGN_KEY_VIOLATION = "23503";

/** The mutation can never succeed, so the client must not send it again. */
class Rejection extends Error {}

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

  async pull(cursor: number, epoch: string | undefined): Promise<PullResponse> {
    const actors = await this.actors.list();
    return this.db.transaction(
      async (tx) => {
        const [state] = await tx
          .select({
            epoch: feedState.epoch,
            head: sql<number>`(select coalesce(max(${entity.seq}), 0) from ${entity})`.mapWith(
              Number,
            ),
          })
          .from(feedState);
        if (!state) throw new Error("Database is not migrated");

        const reset = cursor > 0 && (epoch !== state.epoch || cursor > state.head);
        const from = reset ? 0 : cursor;
        const rows = await tx
          .select()
          .from(entity)
          .where(gt(entity.seq, from))
          .orderBy(asc(entity.seq))
          .limit(PAGE_SIZE);
        return {
          epoch: state.epoch,
          reset,
          cursor: rows.at(-1)?.seq ?? from,
          more: rows.length === PAGE_SIZE,
          entities: await toEntities(tx, rows),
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
      .where(eq(entityVersion.entityId, entityId))
      .orderBy(desc(entityVersion.version));
    return rows.map(({ entityId: _, at, ...row }) => ({ ...row, at: at.toISOString() }));
  }

  private apply(actorId: string, input: { id: string }): Promise<MutationResult> {
    return this.db.transaction(async (tx) => {
      // One writer at a time, until commit. This makes the order of `seq` the order of commits:
      // otherwise a client could pull past a number whose transaction is still open and miss it.
      await tx.execute(sql`select pg_advisory_xact_lock(${WRITE_LOCK})`);

      const [handled] = await tx.select().from(mutation).where(eq(mutation.id, input.id));
      const rejection = handled ? handled.rejection : await this.attempt(tx, actorId, input);
      if (!handled) await tx.insert(mutation).values({ id: input.id, actorId, rejection });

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
      if (isForeignKeyViolation(error)) return "A linked record does not exist";
      throw error;
    }
  }

  private async execute(tx: Transaction, actorId: string, change: Mutation) {
    if (change.op === "create") return this.create(tx, actorId, change);

    const [current] = await tx
      .select()
      .from(entity)
      .where(and(eq(entity.id, change.entityId), eq(entity.type, change.type)));
    const before = (await readData(tx, change.type, [change.entityId])).get(change.entityId);
    if (!current || !before) throw new Rejection("The record does not exist");

    if (change.op === "delete") {
      if (current.deletedAt) return;
      await this.record(tx, actorId, current, "delete", before, []);
      return;
    }

    let next: EntityData;
    if (change.op === "restore") {
      next = await this.dataAt(tx, change.entityId, change.version);
    } else {
      if (current.deletedAt) throw new Rejection("The record was deleted");
      next = { ...before, ...change.data } as EntityData;
    }

    const changed = changedFields(before, next);
    if (!changed.length && !current.deletedAt) return;
    await updateData(tx, change.type, change.entityId, next);
    await this.record(tx, actorId, current, change.op, next, changed);
  }

  private async create(
    tx: Transaction,
    actorId: string,
    change: Extract<Mutation, { op: "create" }>,
  ) {
    const now = new Date();
    const data = { ...entityDefinitions[change.type].defaults, ...change.data } as EntityData;
    const inserted = await tx
      .insert(entity)
      .values({
        id: change.entityId,
        type: change.type,
        version: 1,
        seq: nextSeq,
        createdBy: actorId,
        createdAt: now,
        updatedBy: actorId,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: entity.id });
    if (!inserted.length) throw new Rejection("A record with this id already exists");
    await insertData(tx, change.type, change.entityId, data);
    await tx.insert(entityVersion).values({
      entityId: change.entityId,
      version: 1,
      operation: "create",
      actorId,
      at: now,
      changed: Object.keys(data),
      data,
    });
  }

  /** Moves the entity to its next version and keeps that version in the history. */
  private async record(
    tx: Transaction,
    actorId: string,
    current: EntityRow,
    operation: "update" | "delete" | "restore",
    data: EntityData,
    changed: string[],
  ) {
    const now = new Date();
    const version = current.version + 1;
    await tx
      .update(entity)
      .set({
        version,
        seq: nextSeq,
        updatedBy: actorId,
        updatedAt: now,
        deletedAt: operation === "delete" ? now : null,
      })
      .where(eq(entity.id, current.id));
    await tx
      .insert(entityVersion)
      .values({ entityId: current.id, version, operation, actorId, at: now, changed, data });
  }

  private async dataAt(tx: Transaction, entityId: string, version: number): Promise<EntityData> {
    const [found] = await tx
      .select({ data: entityVersion.data })
      .from(entityVersion)
      .where(and(eq(entityVersion.entityId, entityId), eq(entityVersion.version, version)));
    if (!found) throw new Rejection("This version does not exist");
    return found.data;
  }
}

const nextSeq = sql`nextval('feed')`;

function changedFields(before: EntityData, after: EntityData) {
  const old = new Map(Object.entries(before));
  return Object.entries(after)
    .filter(([field, value]) => old.get(field) !== value)
    .map(([field]) => field);
}

function isForeignKeyViolation(error: unknown) {
  // Drizzle wraps the driver's error.
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && "code" in cause && cause.code === FOREIGN_KEY_VIOLATION;
}
