import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { AgentAnswer, AgentVisitor } from "@unite/contracts";
import { and, eq, gt, inArray, lt, notExists, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "../accounts/access.service.js";
import { lockAccounts } from "../accounts/accounts.service.js";
import { hashSecret, newSecret } from "../accounts/secrets.js";
import { ActorsService } from "../actors/actors.service.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, agentCode, agentGrant, agentToken } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { AgentsService } from "./agents.service.js";
import { type AgentClient, findClient, hostOf, mayReturnTo } from "./clients.js";
import { isForUs, issuer } from "./oauth.js";

/** So that nobody takes one for the token of a session or of an agent that has only that. */
const PREFIX = "uniteg_";
const ACCESS_SECONDS = 60 * 60;
const later = (time: string) => sql`now() + ${time}::interval`;

const INCOMPLETE = "This request is not complete. Start again in Claude.";
const UNKNOWN = "unite does not know the program that asks. Only Claude can be connected.";

const questionSchema = z.object({
  response_type: z.literal("code"),
  client_id: z.string().max(2_000),
  redirect_uri: z.string().max(2_000),
  code_challenge: z.string().regex(/^[\w-]{43}$/),
  code_challenge_method: z.literal("S256"),
  state: z.string().max(4_000).optional(),
  resource: z.string().optional(),
});
type Question = z.infer<typeof questionSchema>;

export interface Tokens {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
}

/**
 * How Claude comes in: OAuth 2.1 with a code and PKCE. Somebody who is signed in has to agree in the app, and
 * Claude then acts as the agent of that person, never as anybody else.
 */
@Injectable()
export class GrantsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly agents: AgentsService,
    private readonly sync: SyncService,
  ) {}

  /** Who asks. Whatever is wrong is said here: nobody is sent on to an address that is not known. */
  async describe(query: string): Promise<AgentVisitor> {
    const { client, question } = await this.read(query);
    return { name: client.name, host: hostOf(question.redirect_uri) };
  }

  /** Where the browser has to go with the answer. */
  async answer(ownerId: string, { query, allow }: AgentAnswer): Promise<string> {
    const { client, question } = await this.read(query);
    const url = new URL(question.redirect_uri);
    if (question.state !== undefined) url.searchParams.set("state", question.state);
    url.searchParams.set("iss", issuer());
    if (!allow) {
      url.searchParams.set("error", "access_denied");
      return url.href;
    }
    const code = newSecret();
    await this.db.insert(agentCode).values({
      hash: hashSecret(code),
      ownerId,
      clientId: client.id,
      clientName: client.name,
      redirectUri: question.redirect_uri,
      challenge: question.code_challenge,
      expiresAt: later("1 minute"),
    });
    url.searchParams.set("code", code);
    return url.href;
  }

  private async read(query: string): Promise<{ client: AgentClient; question: Question }> {
    const { data: question } = questionSchema.safeParse(
      Object.fromEntries(new URLSearchParams(query)),
    );
    if (!question || !isForUs(question.resource)) throw new BadRequestException(INCOMPLETE);
    const client = await findClient(question.client_id).catch((error) => {
      console.error("Claude could not be asked who it is:", error);
      throw new ServiceUnavailableException("Claude could not be reached");
    });
    if (!client || !mayReturnTo(client, question.redirect_uri)) {
      throw new BadRequestException(UNKNOWN);
    }
    return { client, question };
  }

  /** Undefined if the code is wrong. It works only once, also if something else was wrong. */
  async exchange(input: {
    code: string;
    verifier: string;
    clientId: string;
    redirectUri: string | undefined;
  }): Promise<Tokens | undefined> {
    const tokens = await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      await forgetOld(tx);
      const [code] = await tx
        .delete(agentCode)
        .where(eq(agentCode.hash, hashSecret(input.code)))
        .returning();
      const challenge = createHash("sha256").update(input.verifier).digest("base64url");
      if (
        !code ||
        code.challenge !== challenge ||
        code.clientId !== input.clientId ||
        (input.redirectUri !== undefined && code.redirectUri !== input.redirectUri)
      ) {
        return undefined;
      }
      const [owner] = await tx.select().from(actor).where(eq(actor.id, code.ownerId));
      if (!owner || owner.disabledAt) return undefined;
      const agentId = await this.agents.activate(tx, code.ownerId);
      const id = randomUUID();
      const { clientId, clientName } = code;
      await tx.insert(agentGrant).values({ id, agentId, clientId, clientName });
      return issue(tx, id);
    });
    if (tokens) this.sync.announce();
    return tokens;
  }

  async refresh(token: string, clientId: string): Promise<Tokens | undefined> {
    return this.db.transaction(async (tx) => {
      const [found] = await tx
        .select({
          grantId: agentGrant.id,
          clientId: agentGrant.clientId,
          agentId: agentGrant.agentId,
          // An answer can get lost, and several sessions can ask at once.
          isCopy: sql<boolean>`coalesce(${agentToken.usedAt} < now() - interval '1 minute', false)`,
        })
        .from(agentToken)
        .innerJoin(agentGrant, eq(agentGrant.id, agentToken.grantId))
        .where(isValid(token, "refresh"))
        .for("update");
      if (!found || found.clientId !== clientId) return undefined;
      if (found.isCopy) {
        // Nobody can tell who of the two is the right one, so both have to be let in again.
        await tx.delete(agentGrant).where(eq(agentGrant.id, found.grantId));
        return undefined;
      }
      const agent = await this.actors.find(found.agentId);
      if (!agent || agent.disabled) return undefined;
      await tx
        .update(agentToken)
        .set({ usedAt: sql`coalesce(${agentToken.usedAt}, now())` })
        .where(eq(agentToken.hash, hashSecret(token)));
      return issue(tx, found.grantId);
    });
  }

  /** Only for `/api/mcp`. */
  async find(token: string): Promise<Access | undefined> {
    if (!token.startsWith(PREFIX)) return undefined;
    const [found] = await this.db
      .select({
        id: agentGrant.id,
        agentId: agentGrant.agentId,
        isStale: sql<boolean>`coalesce(${agentGrant.lastUsedAt} < now() - interval '1 minute', true)`,
      })
      .from(agentToken)
      .innerJoin(agentGrant, eq(agentGrant.id, agentToken.grantId))
      .where(isValid(token, "access"));
    const agent = found && (await this.actors.find(found.agentId));
    if (!agent || agent.disabled) return undefined;
    if (found.isStale) {
      const change = { lastUsedAt: sql`now()` };
      await this.db.update(agentGrant).set(change).where(eq(agentGrant.id, found.id));
    }
    return { actor: agent, sessionId: undefined };
  }

  /** Claude itself gives it back. */
  async giveBack(token: string) {
    const [found] = await this.db
      .select({ id: agentGrant.id, ownerId: actor.ownerId })
      .from(agentToken)
      .innerJoin(agentGrant, eq(agentGrant.id, agentToken.grantId))
      .innerJoin(actor, eq(actor.id, agentGrant.agentId))
      .where(eq(agentToken.hash, hashSecret(token)));
    if (found?.ownerId) await this.remove(found.ownerId, found.id);
  }

  async remove(ownerId: string, grantId: string) {
    const own = this.db.select({ id: actor.id }).from(actor).where(eq(actor.ownerId, ownerId));
    await this.db
      .delete(agentGrant)
      .where(and(eq(agentGrant.id, grantId), inArray(agentGrant.agentId, own)));
    await this.agents.disconnectIfUnused(ownerId);
  }
}

const isValid = (token: string, kind: "access" | "refresh") =>
  and(
    eq(agentToken.hash, hashSecret(token)),
    eq(agentToken.kind, kind),
    gt(agentToken.expiresAt, sql`now()`),
  );

async function issue(tx: Transaction, grantId: string): Promise<Tokens> {
  const [access, refresh] = [newSecret(PREFIX), newSecret(PREFIX)];
  await tx.insert(agentToken).values([
    { hash: hashSecret(access), grantId, kind: "access", expiresAt: later("1 hour") },
    { hash: hashSecret(refresh), grantId, kind: "refresh", expiresAt: later("90 days") },
  ]);
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: ACCESS_SECONDS,
    refresh_token: refresh,
  };
}

async function forgetOld(tx: Transaction) {
  await tx.delete(agentCode).where(lt(agentCode.expiresAt, sql`now()`));
  await tx.delete(agentToken).where(lt(agentToken.expiresAt, sql`now()`));
  const tokens = tx.select().from(agentToken).where(eq(agentToken.grantId, agentGrant.id));
  await tx.delete(agentGrant).where(notExists(tokens));
}
