import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { cleanText, describeData, type EntityType, hasDoc, isSearchable } from "@unite/contracts";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Subscription } from "rxjs";
import { HelperCrashedError, HelperStoppedError } from "../background/helper.js";
import { Loop } from "../background/loop.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { blob, entity, file, passage, searchState } from "../database/schema.js";
import { plainText, readBlocks } from "../documents/body.js";
import { FilesService } from "../files/files.service.js";
import { currentBody } from "../sync/bodies.js";
import { readData } from "../sync/entity-tables.js";
import { SyncService } from "../sync/sync.service.js";
import { ModelService } from "./model.service.js";
import { toPassages } from "./passages.js";

const PAUSE_MS = 10_000;
/** Text somebody is still writing changes all the time, so the model waits for a break. */
const QUIET = sql`now() - interval '10 seconds'`;
const MAX_CRASHES = 3;
/** Where a picture itself is kept, next to the passages of text about it. */
export const PICTURE_PART = -1;

/** Keeps the search up to date: words within a moment, meaning as soon as the model gets to it. */
@Injectable()
export class SearchIndexService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly words = new Loop("Search index", () => this.indexNext(), PAUSE_MS);
  readonly meanings = new Loop("Language model", () => this.embedNext(), PAUSE_MS);
  private readonly crashes = new Map<string, number>();
  private subscription: Subscription | undefined;

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
    private readonly files: FilesService,
    private readonly model: ModelService,
  ) {}

  onApplicationBootstrap() {
    this.subscription = this.sync.changes.subscribe(this.words.wake);
    this.words.wake();
    if (this.model.enabled) this.meanings.wake();
  }

  async onApplicationShutdown() {
    this.subscription?.unsubscribe();
    this.model.onApplicationShutdown();
    await Promise.all([this.words.stop(), this.meanings.stop()]);
  }

  private async indexNext(): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [next] = await tx
        .select({ id: entity.id, type: entity.type, seq: entity.seq, deletedAt: entity.deletedAt })
        .from(entity)
        .leftJoin(searchState, eq(searchState.entityId, entity.id))
        .where(sql`${searchState.seq} is distinct from ${entity.seq}`)
        .orderBy(asc(entity.seq))
        .limit(1);
      if (!next) return false;
      // So that it cannot be erased meanwhile.
      const [row] = await tx.select().from(entity).where(eq(entity.id, next.id)).for("key share");
      if (!row) return true;
      const parts =
        next.deletedAt || !isSearchable(next.type)
          ? []
          : await this.partsOf(tx, next.id, next.type);
      for (const [index, part] of parts.entries()) {
        await tx
          .insert(passage)
          .values({ entityId: next.id, ...part })
          .onConflictDoUpdate({
            target: [passage.entityId, passage.part],
            // The meaning stays valid for passages that are still the same.
            set: { title: part.title, text: part.text, meaning: null, failed: false },
            setWhere: sql`(${passage.title}, ${passage.text}) is distinct from (${part.title}, ${part.text})`,
          });
        if (index % 100 === 99) await new Promise(setImmediate);
      }
      const last = parts.at(-1)?.part ?? PICTURE_PART - 1;
      await tx
        .delete(passage)
        .where(
          and(
            eq(passage.entityId, next.id),
            sql`(${passage.part} > ${last} or (${passage.part} = ${PICTURE_PART} and ${parts[0]?.part !== PICTURE_PART}))`,
          ),
        );
      await tx
        .insert(searchState)
        .values({ entityId: next.id, seq: next.seq })
        .onConflictDoUpdate({ target: searchState.entityId, set: { seq: next.seq } });
      return true;
    });
  }

  private async partsOf(tx: Transaction, id: string, type: EntityType) {
    const data = (await readData(tx, type, [id])).get(id);
    if (!data) return [];
    const { title, text } = describeData(data);
    let picture = false;
    let content = text;
    if (hasDoc(type)) {
      const blocks = readBlocks(await currentBody(tx, id));
      content = [text, ...blocks.map(({ runs }) => plainText(runs))].filter(Boolean).join("\n");
    }
    if ("hash" in data) {
      const [known] = await tx.select().from(blob).where(eq(blob.hash, data.hash));
      picture = Boolean(known?.preview) && data.mimeType.startsWith("image/");
      content = [text, known?.text].filter(Boolean).join("\n\n");
    }
    const parts = toPassages(cleanText(content)).map((passage, part) => ({
      part,
      title,
      text: passage,
    }));
    return picture ? [{ part: PICTURE_PART, title: "", text: "" }, ...parts] : parts;
  }

  private async embedNext(): Promise<boolean> {
    const [next] = await this.db
      .select({
        entityId: passage.entityId,
        part: passage.part,
        title: passage.title,
        text: passage.text,
        hash: file.hash,
      })
      .from(passage)
      .innerJoin(entity, eq(entity.id, passage.entityId))
      .leftJoin(file, eq(file.id, passage.entityId))
      .where(
        and(
          isNull(passage.meaning),
          eq(passage.failed, false),
          sql`${entity.updatedAt} < ${QUIET}`,
        ),
      )
      // What people work on right now first, then the archive.
      .orderBy(asc(passage.part), desc(entity.updatedAt))
      .limit(1);
    if (!next) return false;
    await this.model.prepare();

    const { entityId, part, title, text, hash } = next;
    const save = (change: { meaning: number[] } | { failed: true }) =>
      this.db
        .update(passage)
        .set(change)
        .where(
          and(
            eq(passage.entityId, entityId),
            eq(passage.part, part),
            // Not if it was edited in the meantime.
            eq(passage.title, title),
            eq(passage.text, text),
          ),
        );
    const image = part === PICTURE_PART && hash ? await this.files.previewOf(hash) : undefined;
    try {
      if (part === PICTURE_PART && !image) await save({ failed: true });
      else {
        const meaning = image
          ? await this.model.ofImage(image)
          : await this.model.ofPassage(title, text);
        await save({ meaning });
      }
    } catch (error) {
      if (error instanceof HelperStoppedError) throw error;
      const key = `${entityId}:${part}`;
      const crashes = (this.crashes.get(key) ?? 0) + 1;
      this.crashes.set(key, crashes);
      if (error instanceof HelperCrashedError && crashes < MAX_CRASHES) throw error;
      console.error("Language model: gave up on a passage:", error);
      await save({ failed: true });
    }
    return true;
  }
}
