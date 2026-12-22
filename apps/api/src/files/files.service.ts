import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { MAX_FILE_BYTES } from "@unite/contracts";
import { asc, eq } from "drizzle-orm";
import { Helper, HelperCrashedError } from "../background/helper.js";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { blob, file } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { StorageService } from "./storage.service.js";

const READ_TIMEOUT_MS = 5 * 60_000;
const IDLE_MS = 60_000;
const PAUSE_MS = 30_000;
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
  }

  async onApplicationShutdown() {
    this.reader.stop();
    await this.loop.stop();
  }

  /** Sending the same content again has no effect. */
  async upload(hash: string, content: Readable) {
    const [known] = await this.db.select().from(blob).where(eq(blob.hash, hash));
    if (known) {
      content.resume();
      return;
    }
    // Onto the disk first: nothing reaches the bucket before it is complete and what it claims to be.
    await inTemporaryFolder(async (folder) => {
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
      if (actual.digest("hex") !== hash)
        throw new UploadError("The content does not match its hash");
      await this.storage.put(contentKey(hash), createReadStream(path), size).catch((error) => {
        console.error("The S3 bucket did not take a file:", error);
        throw new StorageError(
          "The file storage does not respond. The log of the server says more.",
        );
      });
      await this.db.insert(blob).values({ hash, size }).onConflictDoNothing();
    });
    await this.refresh(hash);
    this.loop.wake();
  }

  async open(id: string, range?: string) {
    const found = await this.find(id);
    const content = found && (await this.storage.get(contentKey(found.hash), range));
    return content && { ...content, file: found };
  }

  async openPreview(id: string) {
    const found = await this.find(id);
    return found && this.storage.get(previewKey(found.hash));
  }

  /** Everything the file says, and not just the excerpt that is synced. */
  async textOf(hash: string) {
    const [found] = await this.db.select().from(blob).where(eq(blob.hash, hash));
    return found?.text ?? "";
  }

  async previewOf(hash: string): Promise<Buffer | undefined> {
    const found = await this.storage.get(previewKey(hash));
    return found && Buffer.concat(await found.stream.toArray());
  }

  private async find(id: string) {
    const [found] = await this.db.select().from(file).where(eq(file.id, id));
    return found;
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
      this.db.update(blob).set(change).where(eq(blob.hash, next.hash));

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
        if (error instanceof HelperCrashedError && attempts < MAX_ATTEMPTS) return;
        console.error(`File ${next.hash.slice(0, 8)} could not be read:`, error);
        await save({ state: "failed" });
        return;
      }
      if (result.preview) {
        const image = await readFile(previewPath);
        await this.storage.put(previewKey(next.hash), image, image.length);
      }
      await save({ state: "done", ...result });
    });
    await this.refresh(next.hash);
    return true;
  }
}

async function inTemporaryFolder(work: (folder: string) => Promise<unknown>) {
  const folder = await mkdtemp(join(tmpdir(), "unite-"));
  try {
    await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
