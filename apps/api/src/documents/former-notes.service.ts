import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { asc, eq } from "drizzle-orm";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { formerNote } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { fromMarkdown } from "./body-editor.js";

const PAUSE_MS = 10 * 60_000;

/** Turns the notes from before every record had a text into one. After that, there is nothing left to do. */
@Injectable()
export class FormerNotesService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly loop = new Loop("Turning notes into texts", () => this.next(), PAUSE_MS);

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    this.loop.wake();
  }

  async onApplicationShutdown() {
    await this.loop.stop();
  }

  private async next(): Promise<boolean> {
    const [note] = await this.db
      .select()
      .from(formerNote)
      .orderBy(asc(formerNote.entityId))
      .limit(1);
    if (!note) return false;
    // In a field, every line stood alone. Markdown would put them together.
    const blocks = await fromMarkdown(note.text.replace(/(?<!\n)\n(?!\n)/g, "  \n"));
    await this.sync.adoptText(note.entityId, blocks, (tx) =>
      tx.delete(formerNote).where(eq(formerNote.entityId, note.entityId)),
    );
    return true;
  }
}
