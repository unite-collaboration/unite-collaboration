import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import { asc, eq, sql } from "drizzle-orm";
import { hashSecret, newSecret } from "../accounts/secrets.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, agentGrant } from "../database/schema.js";
import { ensureSettings } from "../sync/completion.js";

const PREFIX = "unite_";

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
  // Until they sign in for the first time. Whoever only has a new address has a session somewhere.
  invited: sql<boolean>`(
    exists (select from "account" where "account"."actor_id" = "actor"."id")
    and not exists (select from "identity" where "identity"."actor_id" = "actor"."id")
    and not exists (select from "session" where "session"."actor_id" = "actor"."id"))`,
  photo: sql<string | null>`(
    select "version" from "actor_photo" where "actor_photo"."actor_id" = "actor"."id"
    order by "is_own" desc limit 1)`,
};

@Injectable()
export class ActorsService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  /** The token appears only here. */
  async createAgent(name: string, ownerId: string | null = null) {
    const token = newSecret(PREFIX);
    return { actor: await this.addAgent(this.db, name, ownerId, hashSecret(token)), token };
  }

  /** Without a token, its person has to let it in, see `GrantsService`. */
  async addAgent(
    tx: Database | Transaction,
    name: string,
    ownerId: string | null,
    tokenHash: string | null = null,
  ): Promise<Actor> {
    const created = { id: randomUUID(), kind: "agent" as const, name, ownerId };
    await tx.insert(actor).values({ ...created, tokenHash });
    await ensureSettings(tx, created.id);
    return { ...created, disabled: false, photo: null };
  }

  /** Somebody who can sign in only once they have an account or a session. */
  async createPerson(tx: Database | Transaction, name: string): Promise<Actor> {
    const created = { id: randomUUID(), kind: "human" as const, name, ownerId: null };
    await tx.insert(actor).values(created);
    await ensureSettings(tx, created.id);
    return { ...created, disabled: false, photo: null };
  }

  async find(id: string): Promise<Actor | undefined> {
    const [found] = await this.db.select(publicColumns).from(actor).where(eq(actor.id, id));
    return found;
  }

  /** Gives an agent a new token, and lets it in again. The old token stops working. */
  async renewToken(id: string) {
    const token = newSecret(PREFIX);
    const change = { tokenHash: hashSecret(token), disabledAt: null };
    await this.db.update(actor).set(change).where(eq(actor.id, id));
    return token;
  }

  async disableAgent(id: string) {
    await this.db.transaction(async (tx) => {
      await tx.update(actor).set({ disabledAt: new Date() }).where(eq(actor.id, id));
      await tx.delete(agentGrant).where(eq(agentGrant.agentId, id));
    });
  }

  /** The agent with this access token, also if it is disabled. */
  async findByToken(token: string): Promise<Actor | undefined> {
    const [found] = await this.db
      .select(publicColumns)
      .from(actor)
      .where(eq(actor.tokenHash, hashSecret(token)));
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
