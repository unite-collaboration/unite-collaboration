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
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Subscription } from "rxjs";
import { ActorsService } from "../actors/actors.service.js";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { actor, agentConnection, agentRequest, comment, entity, task } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { isVisibleTo } from "../sync/visibility.js";
import { callWebhook, type Outcome } from "./webhook.js";

const caller = alias(actor, "caller");
const NAME = "Claude";
const PAUSE_MS = 5_000;
/** Starting a session takes a minute or two. */
const START_MINUTES = 10;
/** An agent that has not called any tool for this long is not coming back. */
const WORK_MINUTES = 30;
const MAX_ATTEMPTS = 6;
const NO_WEBHOOK = "Without a webhook, nothing can wake Claude. It can be added in the settings";

type RequestState = AgentRequest["state"];
const minutesFromNow = (minutes: number) => sql`now() + ${minutes} * interval '1 minute'`;

/** The agent every person can bring along, and what calls it: comments, and tasks assigned to it. */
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
    const token = await this.save(ownerId, known, { webhookUrl: input.webhookUrl, webhookToken });
    const connection = (await this.connection(ownerId)) as AgentConnection;
    return { ...connection, ...(token && { token }) };
  }

  /** Returns the access token if the agent had no access before. */
  private async save(
    ownerId: string,
    known: { agentId: string } | undefined,
    webhook: { webhookUrl: string; webhookToken: string } | Record<string, never>,
  ) {
    let agentId = known?.agentId ?? (await this.agentOf(ownerId));
    let token: string | undefined;
    if (!agentId) {
      const created = await this.actors.createAgent(NAME, ownerId);
      agentId = created.actor.id;
      token = created.token;
    } else if (!known) token = await this.actors.renewToken(agentId);
    const values = { ...webhook, problem: null };
    await this.db
      .insert(agentConnection)
      .values({ agentId, ...values })
      .onConflictDoUpdate({ target: agentConnection.agentId, set: values });
    this.sync.announce();
    return token;
  }

  /** The first one is enough to work through MCP. A webhook can follow, or not. */
  async newToken(ownerId: string): Promise<string> {
    const known = await this.findConnection(ownerId);
    const first = known ? undefined : await this.save(ownerId, known, {});
    if (first) return first;
    const agentId = known?.agentId ?? (await this.agentOf(ownerId));
    if (!agentId) throw new Error("There is no agent to give a token to");
    return this.actors.renewToken(agentId);
  }

  async disconnect(ownerId: string) {
    const known = await this.findConnection(ownerId);
    if (!known) return;
    await this.actors.disableAgent(known.agentId);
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
      .returning({ id: agentRequest.entityId });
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

  /** Calls their own agent again if it did not answer. */
  async retry(ownerId: string, requestId: string) {
    const agentId = await this.agentOf(ownerId);
    if (!agentId) return;
    const [again] = await this.db
      .update(agentRequest)
      .set({ state: "waiting", attempts: 0, problem: null, dueAt: new Date() })
      .where(
        and(
          eq(agentRequest.entityId, requestId),
          eq(agentRequest.state, "failed"),
          eq(agentRequest.agentId, agentId),
        ),
      )
      .returning();
    if (again) await this.sync.refresh([requestId]);
  }

  // The agent's side

  /** Hands out what is waiting. Each request goes to one session only. */
  async takeRequests(agent: Actor) {
    const taken = await this.db
      .update(agentRequest)
      .set({ state: "working", problem: null, dueAt: minutesFromNow(WORK_MINUTES) })
      .where(
        and(eq(agentRequest.agentId, agent.id), inArray(agentRequest.state, ["waiting", "called"])),
      )
      .returning({ id: agentRequest.entityId });
    const ids = taken.map(({ id }) => id);
    if (!ids.length) return [];
    await this.sync.refresh(ids);
    const about = await this.db
      .select({
        requestId: entity.id,
        type: entity.type,
        by: sql<string>`coalesce(${caller.name}, ${actor.name})`,
        at: entity.updatedAt,
        task: task.title,
        comment: comment.body,
        targetId: sql<string>`coalesce(${comment.targetId}, ${entity.id})`,
        parentId: comment.parentId,
        blockId: comment.blockId,
        quote: comment.quote,
      })
      .from(entity)
      .innerJoin(agentRequest, eq(agentRequest.entityId, entity.id))
      .innerJoin(actor, eq(actor.id, entity.createdBy))
      .leftJoin(caller, eq(caller.id, agentRequest.requestedBy))
      .leftJoin(comment, eq(comment.id, entity.id))
      .leftJoin(task, eq(task.id, entity.id))
      .where(and(inArray(entity.id, ids), isNull(entity.deletedAt), isVisibleTo(agent)))
      .orderBy(asc(entity.createdAt));
    // What does not apply is left out: a task has no paragraph, a comment no title.
    return about.map((request) =>
      Object.fromEntries(Object.entries(request).filter(([, value]) => value !== null)),
    );
  }

  /** Also accepts an answer that comes after everyone gave up on it. */
  async findRequest(agentId: string, requestId: string) {
    const [found] = await this.db
      .select({
        state: agentRequest.state,
        targetId: sql<string>`coalesce(${comment.targetId}, ${agentRequest.entityId})`,
        /** First comment of the thread. A task is answered with a comment of its own. */
        threadId: sql<string | null>`coalesce(${comment.parentId}, ${comment.id})`,
      })
      .from(agentRequest)
      .leftJoin(comment, eq(comment.id, agentRequest.entityId))
      .where(and(eq(agentRequest.entityId, requestId), eq(agentRequest.agentId, agentId)));
    return found;
  }

  async finish(requestId: string) {
    await this.setState([requestId], { state: "done", problem: null });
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
      await this.setState([due.entityId], {
        state: "failed",
        problem: "The agent stopped without an answer",
      });
      return true;
    }
    if (due.state === "called") {
      await this.setState([due.entityId], {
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
    const ids = waiting.map(({ entityId }) => entityId);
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
      "There is something for you to do in unite. Call the tool get_requests of unite and work on what it returns. If it returns nothing, stop.",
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

  private async call(
    { agentId, webhookUrl, webhookToken }: typeof agentConnection.$inferSelect,
    text: string,
  ): Promise<Outcome> {
    // Nothing is wrong with the connection, so this is only said where somebody asked for it.
    if (!webhookUrl || !webhookToken) return { result: "refused", problem: NO_WEBHOOK };
    const outcome = await callWebhook({ webhookUrl, webhookToken }, text);
    const problem = outcome.result === "started" ? null : outcome.problem;
    await this.db
      .update(agentConnection)
      .set({ lastCalledAt: new Date(), problem })
      .where(eq(agentConnection.agentId, agentId));
    return outcome;
  }

  private async setState(
    requestIds: string[],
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
      .where(and(inArray(agentRequest.entityId, requestIds), open))
      .returning({ id: agentRequest.entityId });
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
