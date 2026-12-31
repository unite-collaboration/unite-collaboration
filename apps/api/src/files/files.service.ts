import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as pause } from "node:timers/promises";
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { type Actor, MAX_FILE_BYTES } from "@unite/contracts";
import { and, asc, eq, isNull, lt, ne, sql } from "drizzle-orm";
import { Helper, HelperCrashedError, HelperStoppedError } from "../background/helper.js";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { blob, entity, file } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { isVisibleTo } from "../sync/visibility.js";
import { StorageService } from "./storage.service.js";

const READ_TIMEOUT_MS = 5 * 60_000;
const IDLE_MS = 60_000;
const PAUSE_MS = 30_000;
/** Enough to notice within a day what has expired, and to follow quickly when somebody erases a file. */
const CLEANING_PAUSE_MS = 60_000;
/** Uploads can arrive before the entry they belong to. */
const ORPHAN_AGE = sql`now() - interval '1 day'`;
const REMOVAL_WAIT_MS = 10_000;
/** A file that brings the reader down this often is left alone. */
const MAX_ATTEMPTS = 3;

export class UploadError extends Error {}
export class StorageError extends Error {}

const contentKey = (hash: string) => `files/${hash}`;
const previewKey = (hash: string) => `previews/${hash}.webp`;

@Injectable()
export class FilesService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly reader = new Helper(new URL("./reader.js", import.meta.url), {}, IDLE_MS);
  private readonly loop = new Loop("Reading files", () => this.readNext(), PAUSE_MS);
  readonly cleaning = new Loop("Removing deleted files", () => this.cleanNext(), CLEANING_PAUSE_MS);

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly storage: StorageService,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    // The rest of the app works without files, so an outage at the provider must not stop it.
    this.storage.check().catch((error: Error) => {
      console.error(`The S3 bucket cannot be reached (${error.name}). Check the S3_ settings.`);
    });
    this.loop.wake();
    this.cleaning.wake();
  }

  async onApplicationShutdown() {
    this.reader.stop();
    await Promise.all([this.loop.stop(), this.cleaning.stop()]);
  }

  /** Sending the same content again has no effect. */
  async upload(hash: string, content: Readable) {
    if (await this.settled(hash)) content.resume();
    else await this.receive(content, hash);
  }

  /** Takes content whose hash is not known yet, or checks that it is the expected one. */
  async receive(content: Readable, expected?: string): Promise<{ hash: string; size: number }> {
    // Onto the disk first: nothing reaches the bucket before it is complete and what it claims to be.
    const received = await inTemporaryFolder(async (folder) => {
      const path = join(folder, "upload");
      const actual = createHash("sha256");
      let size = 0;
      const inspect = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          size += chunk.length;
          actual.update(chunk);
          done(size > MAX_FILE_BYTES ? new UploadError("The file is too large") : null, chunk);
        },
      });
      await pipeline(content, inspect, createWriteStream(path));
      const hash = actual.digest("hex");
      if (expected && hash !== expected) {
        throw new UploadError("The content does not match its hash");
      }
      if (await this.settled(hash)) return { hash, size };
      await this.storage.put(contentKey(hash), createReadStream(path), size).catch((error) => {
        console.error("The S3 bucket did not take a file:", error);
        throw new StorageError(
          "The file storage does not respond. The log of the server says more.",
        );
      });
      await this.db.insert(blob).values({ hash, size }).onConflictDoNothing();
      return { hash, size };
    });
    await this.refresh(received.hash);
    this.loop.wake();
    return received;
  }

  async open(reader: Actor, id: string, range?: string) {
    const found = await this.find(reader, id);
    const content = found && (await this.storage.get(contentKey(found.hash), range));
    return content && { ...content, file: found };
  }

  async openPreview(reader: Actor, id: string) {
    const found = await this.find(reader, id);
    return found && this.storage.get(previewKey(found.hash));
  }

  /** Everything the file says, and not just the excerpt that is synced. */
  async textOf(hash: string) {
    const [found] = await this.db.select().from(blob).where(eq(blob.hash, hash));
    return found?.text ?? "";
  }

  /** Undefined if this content was never uploaded, or is just being removed. */
  async sizeOf(hash: string): Promise<number | undefined> {
    return (await this.settled(hash))?.size;
  }

  /** All of it at once, for something small such as a picture. */
  async contentOf(hash: string): Promise<Buffer | undefined> {
    const found = await this.storage.get(contentKey(hash));
    return found && Buffer.concat(await found.stream.toArray());
  }

  async previewOf(hash: string): Promise<Buffer | undefined> {
    const found = await this.storage.get(previewKey(hash));
    return found && Buffer.concat(await found.stream.toArray());
  }

  private async find(reader: Actor, id: string) {
    const [found] = await this.db
      .select({ file })
      .from(file)
      .innerJoin(entity, eq(entity.id, file.id))
      .where(and(eq(file.id, id), isVisibleTo(reader)));
    return found?.file;
  }

  /** What is known about the content. If it is just being removed, waits until that is done. */
  private async settled(hash: string) {
    const end = performance.now() + REMOVAL_WAIT_MS;
    for (;;) {
      const [known] = await this.db.select().from(blob).where(eq(blob.hash, hash));
      if (known?.state !== "deleting") return known;
      if (performance.now() > end) throw new StorageError("The same file is just being deleted");
      this.cleaning.wake();
      await pause(100);
    }
  }

  /** Empties the trash, and removes content from the bucket that no file has any more. */
  private async cleanNext(): Promise<boolean> {
    if (await this.sync.eraseExpired()) return true;
    const [orphan] = await this.db
      .select({ hash: blob.hash })
      .from(blob)
      .leftJoin(file, eq(file.hash, blob.hash))
      .where(and(isNull(file.id), ne(blob.state, "deleting"), lt(blob.uploadedAt, ORPHAN_AGE)))
      .limit(1);
    if (orphan) await this.sync.release(orphan.hash);

    const [next] = await this.db.select().from(blob).where(eq(blob.state, "deleting")).limit(1);
    if (!next) return false;
    await this.storage.delete(contentKey(next.hash));
    await this.storage.delete(previewKey(next.hash));
    await this.db.delete(blob).where(eq(blob.hash, next.hash));
    // Somebody may have added the same file again meanwhile. Their device now sends it once more.
    await this.refresh(next.hash);
    return true;
  }

  private async refresh(hash: string) {
    const files = await this.db.select({ id: file.id }).from(file).where(eq(file.hash, hash));
    await this.sync.refresh(files.map(({ id }) => id));
  }

  private async readNext(): Promise<boolean> {
    const [next] = await this.db
      .select()
      .from(blob)
      .where(eq(blob.state, "waiting"))
      .orderBy(asc(blob.attempts), asc(blob.uploadedAt))
      .limit(1);
    if (!next) return false;
    const attempts = next.attempts + 1;
    const save = (change: Partial<typeof blob.$inferInsert>) =>
      this.db
        .update(blob)
        .set(change)
        .where(and(eq(blob.hash, next.hash), eq(blob.state, "waiting")))
        .returning();

    await inTemporaryFolder(async (folder) => {
      const [path, previewPath] = [join(folder, "file"), join(folder, "preview.webp")];
      const content = await this.storage.get(contentKey(next.hash));
      if (!content) return save({ state: "failed" });
      await pipeline(content.stream, createWriteStream(path));
      // Counted before, so that even a crash of the whole server is remembered.
      await save({ attempts });
      let result: { text: string; preview: boolean };
      try {
        result = await this.reader.call({ path, previewPath }, { timeout: READ_TIMEOUT_MS });
      } catch (error) {
        // Otherwise a few restarts at a bad moment would make a good file count as unreadable.
        if (error instanceof HelperStoppedError) return save({ attempts: next.attempts });
        if (error instanceof HelperCrashedError && attempts < MAX_ATTEMPTS) return;
        console.error(`File ${next.hash.slice(0, 8)} could not be read:`, error);
        await save({ state: "failed" });
        return;
      }
      if (result.preview) {
        const image = await readFile(previewPath);
        await this.storage.put(previewKey(next.hash), image, image.length);
      }
      const saved = await save({ state: "done", ...result });
      // Erased while it was being read.
      if (!saved.length) await this.storage.delete(previewKey(next.hash));
    });
    await this.refresh(next.hash);
    return true;
  }
}

async function inTemporaryFolder<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), "unite-"));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
