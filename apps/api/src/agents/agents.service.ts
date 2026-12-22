import {
  BadRequestException,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import type {
  Actor,
  AgentConnection,
  AgentConnectionCreated,
  AgentRequest,
  ConnectAgent,
} from "@unite/contracts";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Subscription } from "rxjs";
import { ActorsService } from "../actors/actors.service.js";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, agentConnection, agentRequest, comment, entity } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { isVisibleTo } from "../sync/visibility.js";
import { callWebhook, type Outcome } from "./webhook.js";

const NAME = "Claude";
const PAUSE_MS = 5_000;
/** Starting a session takes a minute or two. */
const START_MINUTES = 10;
/** An agent that has not called any tool for this long is not coming back. */
const WORK_MINUTES = 30;
const MAX_ATTEMPTS = 6;

type RequestState = AgentRequest["state"];
const minutesFromNow = (minutes: number) => sql`now() + ${minutes} * interval '1 minute'`;

/** The agent every person can bring along, and the comments that call it. */
@Injectable()
export class AgentsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly loop = new Loop("Calling agents", () => this.next(), PAUSE_MS);
  private subscription: Subscription | undefined;

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly actors: ActorsService,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    this.subscription = this.sync.changes.subscribe(this.loop.wake);
    this.loop.wake();
  }

  async onApplicationShutdown() {
    this.subscription?.unsubscribe();
    await this.loop.stop();
  }

  // The connection, managed by the person the agent belongs to

  async connection(ownerId: string): Promise<AgentConnection | undefined> {
    const found = await this.findConnection(ownerId);
    if (!found) return undefined;
    const { webhookToken: _, lastCalledAt, ...connection } = found;
    return { ...connection, lastCalledAt: lastCalledAt?.toISOString() ?? null };
  }

  async connect(ownerId: string, input: ConnectAgent): Promise<AgentConnectionCreated> {
    const known = await this.findConnection(ownerId);
    const webhookToken = input.webhookToken ?? known?.webhookToken;
    if (!webhookToken) throw new BadRequestException("The token of the webhook is missing");
    let agentId = known?.agentId ?? (await this.agentOf(ownerId));
    let token: string | undefined;
    if (!agentId) {
      const created = await this.actors.create("agent", NAME, ownerId);
      agentId = created.actor.id;
      token = created.token;
    } else if (!known) token = await this.actors.renewToken(agentId);
    const values = { webhookUrl: input.webhookUrl, webhookToken, problem: null };
    await this.db
      .insert(agentConnection)
      .values({ agentId, ...values })
      .onConflictDoUpdate({ target: agentConnection.agentId, set: values });
    this.sync.announce();
    const connection = (await this.connection(ownerId)) as AgentConnection;
    return { ...connection, ...(token && { token }) };
  }

  async renewToken(ownerId: string): Promise<string | undefined> {
    const known = await this.findConnection(ownerId);
    return known && this.actors.renewToken(known.agentId);
  }

  async disconnect(ownerId: string) {
    const known = await this.findConnection(ownerId);
    if (!known) return;
    await this.actors.disable(known.agentId);
    await this.db.delete(agentConnection).where(eq(agentConnection.agentId, known.agentId));
    const open = await this.db
      .update(agentRequest)
      .set({ state: "failed", problem: "The agent was disconnected" })
      .where(
        and(
          eq(agentRequest.agentId, known.agentId),
          inArray(agentRequest.state, ["waiting", "called", "working"]),
        ),
      )
      .returning({ id: agentRequest.commentId });
    await this.sync.refresh(open.map(({ id }) => id));
    this.sync.announce();
  }

  /** Starts the agent once, to see whether the settings are right. */
  async test(ownerId: string): Promise<Outcome> {
    const known = await this.findConnection(ownerId);
    if (!known) return { result: "refused", problem: "No agent is connected" };
    const text =
      "This is a connection test. Call the tool who_is_here of unite, then stop. Change nothing.";
    return this.call(known, text);
  }

  /** Calls the agent again for a comment it did not answer. */
  async retry(ownerId: string, commentId: string) {
    const agentId = await this.agentOf(ownerId);
    if (!agentId) return;
    const [again] = await this.db
      .update(agentRequest)
      .set({ state: "waiting", attempts: 0, problem: null, dueAt: new Date() })
      .where(
        and(
          eq(agentRequest.commentId, commentId),
          eq(agentRequest.agentId, agentId),
          eq(agentRequest.state, "failed"),
        ),
      )
      .returning();
    if (again) await this.sync.refresh([commentId]);
  }

  // The agent's side

  /** Hands out what is waiting. Each comment goes to one session only. */
  async takeRequests(agent: Actor) {
    const taken = await this.db
      .update(agentRequest)
      .set({ state: "working", problem: null, dueAt: minutesFromNow(WORK_MINUTES) })
      .where(
        and(eq(agentRequest.agentId, agent.id), inArray(agentRequest.state, ["waiting", "called"])),
      )
      .returning({ id: agentRequest.commentId });
    const ids = taken.map(({ id }) => id);
    if (!ids.length) return [];
    await this.sync.refresh(ids);
    return this.db
      .select({
        commentId: comment.id,
        comment: comment.body,
        by: actor.name,
        at: entity.createdAt,
        targetId: comment.targetId,
        parentId: comment.parentId,
        blockId: comment.blockId,
        quote: comment.quote,
      })
      .from(comment)
      .innerJoin(entity, eq(entity.id, comment.id))
      .innerJoin(actor, eq(actor.id, entity.createdBy))
      .where(and(inArray(comment.id, ids), isVisibleTo(agent)))
      .orderBy(asc(entity.createdAt));
  }

  /** Also accepts an answer that comes after everyone gave up on it. */
  async findRequest(agentId: string, commentId: string) {
    const [found] = await this.db
      .select({
        state: agentRequest.state,
        targetId: comment.targetId,
        /** First comment of the thread. */
        threadId: sql<string>`coalesce(${comment.parentId}, ${comment.id})`,
      })
      .from(agentRequest)
      .innerJoin(comment, eq(comment.id, agentRequest.commentId))
      .where(and(eq(agentRequest.commentId, commentId), eq(agentRequest.agentId, agentId)));
    return found;
  }

  async finish(commentId: string) {
    await this.setState([commentId], { state: "done", problem: null });
  }

  /** Any tool call shows that the agent is still busy. */
  async noteActivity(agentId: string) {
    await this.db
      .update(agentRequest)
      .set({ dueAt: minutesFromNow(WORK_MINUTES) })
      .where(and(eq(agentRequest.agentId, agentId), eq(agentRequest.state, "working")));
  }

  // Calling

  private async next(): Promise<boolean> {
    const [due] = await this.db
      .select()
      .from(agentRequest)
      .where(
        and(
          inArray(agentRequest.state, ["waiting", "called", "working"]),
          lte(agentRequest.dueAt, sql`now()`),
        ),
      )
      .orderBy(asc(agentRequest.dueAt))
      .limit(1);
    if (!due) return false;
    if (due.state === "working") {
      await this.setState([due.commentId], {
        state: "failed",
        problem: "The agent stopped without an answer",
      });
      return true;
    }
    if (due.state === "called") {
      await this.setState([due.commentId], {
        state: "failed",
        problem: "The agent was started but did not fetch the request. Is unite connected to it?",
      });
      return true;
    }
    await this.callFor(due.agentId);
    return true;
  }

  /** One call covers everything that is waiting for the same agent. */
  private async callFor(agentId: string) {
    const waiting = await this.db
      .select()
      .from(agentRequest)
      .where(
        and(
          eq(agentRequest.agentId, agentId),
          eq(agentRequest.state, "waiting"),
          lte(agentRequest.dueAt, sql`now()`),
        ),
      );
    const ids = waiting.map(({ commentId }) => commentId);
    const [known] = await this.db
      .select()
      .from(agentConnection)
      .where(eq(agentConnection.agentId, agentId));
    if (!known) {
      await this.setState(ids, { state: "failed", problem: "The agent was disconnected" });
      return;
    }
    const outcome = await this.call(
      known,
      "Someone mentioned you in unite. Call the tool get_requests of unite and work on what it returns. If it returns nothing, stop.",
    );
    const attempts = Math.max(...waiting.map((request) => request.attempts)) + 1;
    if (outcome.result === "started") {
      const { sessionUrl } = outcome;
      const change = { state: "called", problem: null, sessionUrl } as const;
      await this.setState(ids, { ...change, dueAt: minutesFromNow(START_MINUTES) });
    } else if (outcome.result === "busy") {
      // Its own limit, not a failure. It says when to come back.
      const dueAt = minutesFromNow(outcome.retryAfterSeconds / 60);
      await this.setState(ids, { problem: outcome.problem, dueAt });
    } else if (outcome.result === "refused" || attempts >= MAX_ATTEMPTS) {
      await this.setState(ids, { state: "failed", problem: outcome.problem });
    } else {
      const dueAt = minutesFromNow(2 ** (attempts - 1) / 2);
      await this.setState(ids, { problem: outcome.problem, attempts, dueAt });
    }
  }

  private async call(connection: typeof agentConnection.$inferSelect, text: string) {
    const outcome = await callWebhook(connection, text);
    const problem = outcome.result === "started" ? null : outcome.problem;
    await this.db
      .update(agentConnection)
      .set({ lastCalledAt: new Date(), problem })
      .where(eq(agentConnection.agentId, connection.agentId));
    return outcome;
  }

  private async setState(
    commentIds: string[],
    change: {
      state?: RequestState;
      problem: string | null;
      sessionUrl?: string | null;
      attempts?: number;
      dueAt?: ReturnType<typeof sql>;
    },
  ) {
    // Whoever was faster wins: the agent may have fetched or answered it while it was being called.
    const open =
      change.state === "done" ? undefined : inArray(agentRequest.state, openStates(change));
    const changed = await this.db
      .update(agentRequest)
      .set(change)
      .where(and(inArray(agentRequest.commentId, commentIds), open))
      .returning({ id: agentRequest.commentId });
    await this.sync.refresh(changed.map(({ id }) => id));
  }

  private async findConnection(ownerId: string) {
    const [found] = await this.db
      .select({
        agentId: agentConnection.agentId,
        webhookUrl: agentConnection.webhookUrl,
        webhookToken: agentConnection.webhookToken,
        lastCalledAt: agentConnection.lastCalledAt,
        problem: agentConnection.problem,
      })
      .from(agentConnection)
      .innerJoin(actor, eq(actor.id, agentConnection.agentId))
      .where(eq(actor.ownerId, ownerId));
    return found;
  }

  /** Stays the same when somebody disconnects and connects again, and so does its history. */
  private async agentOf(ownerId: string) {
    const [found] = await this.db.select().from(actor).where(eq(actor.ownerId, ownerId));
    return found?.id;
  }
}

const openStates = ({ state }: { state?: RequestState }): RequestState[] =>
  state === "failed" ? ["waiting", "called", "working"] : ["waiting"];
