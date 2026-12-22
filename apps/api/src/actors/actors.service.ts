import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import { asc, eq, sql } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor } from "../database/schema.js";
import { ensureSettings } from "../sync/completion.js";

// Tokens are random and long, so a fast hash is enough to protect them at rest.
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const newToken = () => `unite_${randomBytes(32).toString("base64url")}`;

const publicColumns = {
  id: actor.id,
  kind: actor.kind,
  name: actor.name,
  ownerId: actor.ownerId,
  // An agent may do what its owner may do, so it goes when they go.
  // Written out, because Drizzle leaves out the table where it seems to be clear.
  disabled: sql<boolean>`("actor"."disabled_at" is not null or exists (
    select from "actor" as "owner"
    where "owner"."id" = "actor"."owner_id" and "owner"."disabled_at" is not null))`,
};

@Injectable()
export class ActorsService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  async create(kind: Actor["kind"], name: string, ownerId: string | null = null) {
    const token = newToken();
    const created = { id: randomUUID(), kind, name, ownerId };
    await this.db.insert(actor).values({ ...created, tokenHash: hash(token) });
    await ensureSettings(this.db, created.id);
    return { actor: { ...created, disabled: false } satisfies Actor, token };
  }

  async find(id: string): Promise<Actor | undefined> {
    const [found] = await this.db.select(publicColumns).from(actor).where(eq(actor.id, id));
    return found;
  }

  /** The old token stops working. */
  async renewToken(id: string) {
    const token = newToken();
    const change = { tokenHash: hash(token), disabledAt: null };
    await this.db.update(actor).set(change).where(eq(actor.id, id));
    return token;
  }

  async disable(id: string) {
    await this.db.update(actor).set({ disabledAt: new Date() }).where(eq(actor.id, id));
  }

  async findByToken(token: string): Promise<Actor | undefined> {
    const found = await this.ownerOf(token);
    return found?.disabled ? undefined : found;
  }

  /** The token was valid, but somebody took this access away. */
  async hasEnded(token: string): Promise<boolean> {
    return (await this.ownerOf(token))?.disabled ?? false;
  }

  private async ownerOf(token: string): Promise<Actor | undefined> {
    const [found] = await this.db
      .select(publicColumns)
      .from(actor)
      .where(eq(actor.tokenHash, hash(token)));
    return found;
  }

  /**
   * Includes disabled actors: their names still appear in history and comments. Oldest first. Clients
   * give out colours in this order, so it must not change.
   */
  list(): Promise<Actor[]> {
    return this.db.select(publicColumns).from(actor).orderBy(asc(actor.createdAt), asc(actor.id));
  }
}
