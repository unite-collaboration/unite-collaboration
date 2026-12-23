import { createHash } from "node:crypto";
import { BadRequestException, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { Helper, HelperCrashedError, HelperStoppedError } from "../background/helper.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actorPhoto } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { googleAddresses } from "./google.service.js";

const TIMEOUT_MS = 15_000;
const IDLE_MS = 60_000;
const MAX_BYTES = 5_000_000;

/** What people look like: as at Google, or as they want to. */
@Injectable()
export class PhotosService implements OnApplicationShutdown {
  private readonly helper = new Helper(new URL("./portrait.js", import.meta.url), {}, IDLE_MS);

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
  ) {}

  onApplicationShutdown() {
    this.helper.stop();
  }

  /** The one they chose goes first. */
  async find(actorId: string) {
    const [found] = await this.db
      .select({ image: actorPhoto.image })
      .from(actorPhoto)
      .where(eq(actorPhoto.actorId, actorId))
      .orderBy(desc(actorPhoto.isOwn))
      .limit(1);
    return found?.image;
  }

  async choose(actorId: string, image: Buffer) {
    try {
      await this.save(actorId, true, image);
    } catch (error) {
      if (error instanceof HelperCrashedError || error instanceof HelperStoppedError) throw error;
      console.error("A picture could not be read:", error instanceof Error ? error.message : error);
      throw new BadRequestException("This is not a picture that can be read");
    }
  }

  /** Back to the one from Google. */
  async forget(actorId: string) {
    await this.db
      .delete(actorPhoto)
      .where(and(eq(actorPhoto.actorId, actorId), eq(actorPhoto.isOwn, true)));
    this.sync.announce();
  }

  /** Signing in never waits for this, and works without. */
  async takeFromGoogle(actorId: string, address: string) {
    try {
      if (!isFromGoogle(address)) return;
      const response = await fetch(largerAt(address), {
        // Only Google may say where the server looks.
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Google answered with ${response.status}`);
      const image = Buffer.from(await response.arrayBuffer());
      if (image.length > MAX_BYTES) throw new Error("It is too large");
      await this.save(actorId, false, image);
    } catch (error) {
      if (error instanceof HelperStoppedError) return;
      console.error("No picture from Google:", error instanceof Error ? error.message : error);
    }
  }

  private async save(actorId: string, isOwn: boolean, original: Buffer) {
    const small = await this.helper.call<Uint8Array>(original, { timeout: TIMEOUT_MS });
    const image = Buffer.from(small);
    const version = createHash("sha256").update(image).digest("hex").slice(0, 16);
    const saved = await this.db
      .insert(actorPhoto)
      .values({ actorId, isOwn, image, version })
      .onConflictDoUpdate({
        target: [actorPhoto.actorId, actorPhoto.isOwn],
        set: { image, version },
        setWhere: sql`${actorPhoto.version} <> excluded.version`,
      })
      .returning({ version: actorPhoto.version });
    if (saved.length) this.sync.announce();
  }
}

function isFromGoogle(address: string) {
  if (!URL.canParse(address)) return false;
  const { protocol, hostname, origin } = new URL(address);
  const { pictures } = googleAddresses();
  if (pictures) return origin === pictures;
  return protocol === "https:" && hostname.endsWith(".googleusercontent.com");
}

/** Google says in the address how large the picture is, and gives a tiny one first. */
const largerAt = (address: string) => address.replace(/=s\d+(-c)?$/, "=s256-c");
