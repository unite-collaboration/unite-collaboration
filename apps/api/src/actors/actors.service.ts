import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor } from "../database/schema.js";

// Tokens are random and long, so a fast hash is enough to protect them at rest.
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const publicColumns = { id: actor.id, kind: actor.kind, name: actor.name };

@Injectable()
export class ActorsService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  async create(kind: Actor["kind"], name: string) {
    const token = `unite_${randomBytes(32).toString("base64url")}`;
    const created: Actor = { id: randomUUID(), kind, name };
    await this.db.insert(actor).values({ ...created, tokenHash: hash(token) });
    return { actor: created, token };
  }

  async findByToken(token: string): Promise<Actor | undefined> {
    const [found] = await this.db
      .select(publicColumns)
      .from(actor)
      .where(and(eq(actor.tokenHash, hash(token)), isNull(actor.disabledAt)));
    return found;
  }

  /** Includes disabled actors: their names still appear in history and comments. */
  /** Oldest first. Clients give out colours in this order, so it must not change. */
  list(): Promise<Actor[]> {
    return this.db.select(publicColumns).from(actor).orderBy(asc(actor.createdAt), asc(actor.id));
  }
}
