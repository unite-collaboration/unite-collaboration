import {
  BadRequestException,
  ConflictException,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import {
  type Actor,
  type AgentConnection,
  type AgentProvider,
  type AgentRequest,
  agentNames,
  type ConnectAgent,
} from "@unite/contracts";
import {
  and,
  asc,
  eq,
  exists,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Subscription } from "rxjs";
import { lockAccounts } from "../accounts/accounts.service.js";
import { ActorsService } from "../actors/actors.service.js";
import { Loop } from "../background/loop.js";
import type { Database, Transaction } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  actor,
  agentCode,
  agentConnection,
  agentGrant,
  agentRequest,
  agentToken,
  blob,
  comment,
  entity,
  file,
  message,
  run,
  task,
} from "../database/schema.js";
import { decrypt, encrypt, secretOf } from "../encryption.js";
import { tellOfFailed } from "../notifications/notify.js";
import { STOPPING_MINUTES } from "../sync/automations.js";
import { lockFeed } from "../sync/feed.js";
import { SyncService } from "../sync/sync.service.js";
import { isVisibleTo } from "../sync/visibility.js";
import { endCalls, letInForCall } from "./tokens.js";
import { callWebhook, type Outcome, webhookOf } from "./webhook.js";

const caller = alias(actor, "caller");
/** What a message answers. */
const answered = alias(message, "answered");
const answeredEntity = alias(entity, "answered_entity");
const answeredBy = alias(actor, "answered_by");
const PAUSE_MS = 5_000;
/** Starting a session takes a minute or two. */
const START_MINUTES = 10;
/** An agent that has not called any tool for this long is not coming back. */
const WORK_MINUTES = 30;
const MAX_ATTEMPTS = 6;
/** How long a run waits for the file it is about. */
const FILE_MINUTES = 30;
const NO_WEBHOOK = "Without a webhook, nothing can wake the agent. It can be added in the settings";

/** What is known about one webhook says nothing about the next. */
const NEVER_CALLED = { lastCalledAt: null, answeredAt: null, problem: null };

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
    const { webhookToken: _, lastCalledAt, answeredAt, ...connection } = found;
    const grants = await this.db
      .select()
      .from(agentGrant)
      .where(and(eq(agentGrant.agentId, found.agentId), canComeBack(this.db)))
      .orderBy(asc(agentGrant.createdAt));
    return {
      ...connection,
      lastCalledAt: lastCalledAt?.toISOString() ?? null,
      answeredAt: answeredAt?.toISOString() ?? null,
      grants: grants.map(({ id, clientName, createdAt, lastUsedAt }) => ({
        id,
        name: clientName,
        createdAt: createdAt.toISOString(),
        lastUsedAt: lastUsedAt?.toISOString() ?? null,
      })),
    };
  }

  /** What can wake the agent. It works in unite only once its person lets it in, see `GrantsService`. */
  async connect(ownerId: string, input: ConnectAgent): Promise<AgentConnection> {
    const { provider = "claude" } = input;
    const webhook = webhookOf(provider, input.webhookUrl);
    if ("problem" in webhook) throw new BadRequestException(webhook.problem);
    const known = await this.findConnection(ownerId);
    // The secret of one provider is no business of another.
    const isSame = known?.provider === provider;
    const webhookToken =
      input.webhookToken ??
      (isSame &&
        known?.webhookToken &&
        decrypt(known.webhookToken, secretOf.webhook(known.agentId)));
    if (!webhookToken) throw new BadRequestException("The token of the webhook is missing");
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      const agentId = await this.activate(tx, ownerId, provider);
      if (!isSame || !known.webhookUrl) await nameAfter(tx, agentId, provider);
      await tx
        .update(agentConnection)
        .set({
          provider,
          webhookUrl: webhook.url,
          webhookToken: encrypt(webhookToken, secretOf.webhook(agentId)),
          ...NEVER_CALLED,
        })
        .where(eq(agentConnection.agentId, agentId));
      // Whoever changes the key may do so because somebody else has the old one.
      if (!isSame || input.webhookToken) await endCalls(tx, agentId);
    });
    this.sync.announce();
    return (await this.connection(ownerId)) as AgentConnection;
  }

  /** The agent of this person, ready to work. Whoever calls this has locked the accounts. */
  async activate(tx: Transaction, ownerId: string, provider: AgentProvider): Promise<string> {
    const [known] = await tx.select().from(actor).where(eq(actor.ownerId, ownerId));
    const isConnected =
      known && (await tx.$count(agentConnection, eq(agentConnection.agentId, known.id)));
    if (known && !isConnected) await nameAfter(tx, known.id, provider);
    if (known?.disabledAt) {
      // An access token from before it was disconnected must not work again.
      const change = { disabledAt: null, tokenHash: null };
      await tx.update(actor).set(change).where(eq(actor.id, known.id));
    }
    const agentId = known?.id ?? (await this.actors.addAgent(tx, agentNames[provider], ownerId)).id;
    await tx.insert(agentConnection).values({ agentId, provider }).onConflictDoNothing();
    return agentId;
  }

  /** What its person writes after an @. It must not be somebody else who can be meant that way. */
  async rename(ownerId: string, name: string) {
    await this.db.transaction(async (tx) => {
      await lockAccounts(tx);
      const [taken] = await tx
        .select({ id: actor.id })
        .from(actor)
        .where(
          and(
            isNull(actor.ownerId),
            isNull(actor.disabledAt),
            sql`lower(${name}) in (lower(${actor.name}), lower(split_part(${actor.name}, ' ', 1)))`,
          ),
        );
      if (taken) throw new ConflictException("Somebody here has this name already");
      await tx.update(actor).set({ name }).where(eq(actor.ownerId, ownerId));
    });
    this.sync.announce();
  }

  async removeWebhook(ownerId: string) {
    const known = await this.findConnection(ownerId);
    if (!known) return;
    await this.db
      .update(agentConnection)
      .set({ webhookUrl: null, webhookToken: null, ...NEVER_CALLED })
      .where(eq(agentConnection.agentId, known.agentId));
    await endCalls(this.db, known.agentId);
    await this.disconnectIfUnused(ownerId);
  }

  async removeToken(ownerId: string) {
    await this.db.update(actor).set({ tokenHash: null }).where(eq(actor.ownerId, ownerId));
    await this.disconnectIfUnused(ownerId);
  }

  /** Nobody should be able to give a task to an agent that has no way in any more. */
  async disconnectIfUnused(ownerId: string) {
    const left = await this.connection(ownerId);
    if (left && !left.webhookUrl && !left.hasToken && !left.grants.length) {
      await this.disconnect(ownerId);
    }
  }

  async disconnect(ownerId: string) {
    await this.db.delete(agentCode).where(eq(agentCode.ownerId, ownerId));
    const known = await this.findConnection(ownerId);
    if (!known) return;
    await this.actors.disableAgent(known.agentId);
    await this.db.delete(agentConnection).where(eq(agentConnection.agentId, known.agentId));
    await endCalls(this.db, known.agentId);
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
    const ids = open.map(({ id }) => id);
    await this.tellOfFailed(ids);
    await this.sync.refresh(ids);
    this.sync.announce();
  }

  /** Starts the agent once, to see whether the settings are right. */
  async test(ownerId: string): Promise<Outcome> {
    const known = await this.findConnection(ownerId);
    if (!known) return { result: "refused", problem: "No agent is connected" };
    const text =
      "This is a connection test. Call the tool get_requests of unite. If it returns nothing, stop.";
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

  /**
   * Their own agent is to stop with a run. Nobody can end its session from here, but it hears of it with its next step, and
   * what it says after that does not count.
   */
  async cancel(ownerId: string, runId: string) {
    const agentId = await this.agentOf(ownerId);
    if (!agentId) return;
    const [cancelled] = await this.db
      .update(agentRequest)
      // When it ended: see `causesOf`.
      .set({ state: "cancelled", problem: null, dueAt: new Date() })
      .where(
        and(
          eq(agentRequest.entityId, runId),
          eq(agentRequest.agentId, agentId),
          inArray(agentRequest.state, ["waiting", "called", "working"]),
          exists(this.db.select().from(run).where(eq(run.id, runId))),
        ),
      )
      .returning();
    // The next one can begin.
    if (cancelled) await this.sync.refresh([runId]);
  }

  /** What a session of this agent may still be working on, although its person has stopped it. */
  async stoppedLately(agentId: string) {
    const stopped = await this.db
      .select({ id: agentRequest.entityId })
      .from(agentRequest)
      .where(
        and(
          eq(agentRequest.agentId, agentId),
          eq(agentRequest.state, "cancelled"),
          gt(agentRequest.dueAt, sql`now() - ${STOPPING_MINUTES} * interval '1 minute'`),
        ),
      );
    return stopped.map(({ id }) => id);
  }

  // The agent's side

  /** Hands out what is waiting. Each request goes to one session only. */
  async takeRequests(agent: Actor) {
    await this.db
      .update(agentConnection)
      .set({ answeredAt: new Date() })
      .where(and(eq(agentConnection.agentId, agent.id), isNotNull(agentConnection.lastCalledAt)));
    const ids = await this.db.transaction(async (tx) => {
      // Two sessions may ask at the same time.
      await tx.select().from(actor).where(eq(actor.id, agent.id)).for("update");
      const isOpen = inArray(agentRequest.state, ["waiting", "called"]);
      const waiting = await tx
        .select({ id: agentRequest.entityId, runId: run.id })
        .from(agentRequest)
        .innerJoin(entity, eq(entity.id, agentRequest.entityId))
        .leftJoin(run, eq(run.id, agentRequest.entityId))
        .where(and(eq(agentRequest.agentId, agent.id), isOpen, isReadable, isTurn("working")))
        .orderBy(asc(entity.createdAt), asc(entity.id));
      const [first] = waiting.filter(({ runId }) => runId);
      const next = waiting.filter((each) => !each.runId || each === first).map(({ id }) => id);
      if (!next.length) return [];
      const taken = await tx
        .update(agentRequest)
        .set({ state: "working", problem: null, dueAt: minutesFromNow(WORK_MINUTES) })
        .where(and(inArray(agentRequest.entityId, next), isOpen))
        .returning({ id: agentRequest.entityId });
      return taken.map(({ id }) => id);
    });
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
        // Of a private conversation, only this is handed out, and not what else was said there.
        message: message.body,
        conversationId: message.conversationId,
        answersTo: sql<object | null>`case when ${answeredEntity.id} is not null then
          jsonb_build_object('id', ${answered.id}, 'by', ${answeredBy.name}, 'message', ${answered.body}) end`,
        targetId: sql<string | null>`case when ${message.id} is null
          then coalesce(${comment.targetId}, ${entity.id}) end`,
        parentId: comment.parentId,
        blockId: comment.blockId,
        quote: comment.quote,
      })
      .from(entity)
      .innerJoin(agentRequest, eq(agentRequest.entityId, entity.id))
      .innerJoin(actor, eq(actor.id, entity.createdBy))
      .leftJoin(caller, eq(caller.id, agentRequest.requestedBy))
      .leftJoin(comment, eq(comment.id, entity.id))
      .leftJoin(message, eq(message.id, entity.id))
      .leftJoin(answered, eq(answered.id, message.replyToId))
      .leftJoin(
        answeredEntity,
        and(eq(answeredEntity.id, answered.id), isNull(answeredEntity.deletedAt)),
      )
      .leftJoin(answeredBy, eq(answeredBy.id, answeredEntity.createdBy))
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
        isRun: sql<boolean>`${run.id} is not null`,
        targetId: sql<string>`coalesce(${comment.targetId}, ${message.conversationId}, ${agentRequest.entityId})`,
        /** Only for a message, which is answered with another one. */
        conversationId: message.conversationId,
        /** First comment of the thread. A task is answered with a comment of its own. */
        threadId: sql<string | null>`coalesce(${comment.parentId}, ${comment.id})`,
      })
      .from(agentRequest)
      .leftJoin(comment, eq(comment.id, agentRequest.entityId))
      .leftJoin(message, eq(message.id, agentRequest.entityId))
      .leftJoin(run, eq(run.id, agentRequest.entityId))
      .where(and(eq(agentRequest.entityId, requestId), eq(agentRequest.agentId, agentId)));
    return found;
  }

  async finish(requestId: string) {
    await this.setState([requestId], { state: "done", problem: null });
  }

  /** The task with which it asks. It waits for it only from `finishRun` on. */
  async connectTask(requestId: string, taskId: string) {
    await this.db.update(agentRequest).set({ taskId }).where(eq(agentRequest.entityId, requestId));
  }

  /** What Claude says to a run is part of it, not a comment. With a task, it goes on once that is done. */
  async finishRun(requestId: string, answer: string, taskId: string | null) {
    await this.db
      .update(agentRequest)
      .set({
        state: "done",
        problem: null,
        answer,
        taskId,
        needsYou: taskId !== null,
        // When it was finished: see `causesOf`.
        dueAt: new Date(),
      })
      .where(and(eq(agentRequest.entityId, requestId), ne(agentRequest.state, "cancelled")));
    await this.sync.refresh([requestId]);
  }

  /** Whether there is another run after this one. */
  async hasMore(agentId: string) {
    const [more] = await this.db
      .select({ id: run.id })
      .from(agentRequest)
      .innerJoin(run, eq(run.id, agentRequest.entityId))
      .where(
        and(
          eq(agentRequest.agentId, agentId),
          inArray(agentRequest.state, ["waiting", "called"]),
          isReadable,
        ),
      )
      .limit(1);
    return more !== undefined;
  }

  /** Whoever has started a run has to know that it did not get to its end. */
  private async tellOfFailed(requestIds: string[]) {
    if (!requestIds.length) return;
    await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      const runs = await tx
        .select({
          automationId: run.automationId,
          personId: entity.createdBy,
          agentId: agentRequest.agentId,
        })
        .from(run)
        .innerJoin(entity, eq(entity.id, run.id))
        .innerJoin(agentRequest, eq(agentRequest.entityId, run.id))
        .where(and(inArray(run.id, requestIds), isNull(entity.deletedAt)));
      for (const { automationId, personId, agentId } of runs) {
        await tellOfFailed(tx, automationId, personId, agentId);
      }
    });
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
          isReadable,
          or(ne(agentRequest.state, "waiting"), isTurn("called", "working")),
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
    // Whoever was offline sends several at once. Something else may have woken this up in between.
    await this.sync.whole();
    const due = await this.db
      .select({ ...getTableColumns(agentRequest), runId: run.id })
      .from(agentRequest)
      .innerJoin(entity, eq(entity.id, agentRequest.entityId))
      .leftJoin(run, eq(run.id, agentRequest.entityId))
      .where(
        and(
          eq(agentRequest.agentId, agentId),
          eq(agentRequest.state, "waiting"),
          lte(agentRequest.dueAt, sql`now()`),
          isReadable,
          isTurn("called", "working"),
        ),
      )
      .orderBy(asc(entity.createdAt), asc(entity.id));
    const [first] = due.filter(({ runId }) => runId);
    const waiting = due.filter((each) => !each.runId || each === first);
    if (!waiting.length) return;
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
    { agentId, provider, webhookUrl, webhookToken }: typeof agentConnection.$inferSelect,
    text: string,
  ): Promise<Outcome> {
    // Nothing is wrong with the connection, so this is only said where somebody asked for it.
    if (!webhookUrl || !webhookToken) return { result: "refused", problem: NO_WEBHOOK };
    const isThis = eq(agentConnection.agentId, agentId);
    // Before the call, because the agent can come while it is still going on.
    await this.db.update(agentConnection).set({ lastCalledAt: new Date() }).where(isThis);
    const token = decrypt(webhookToken, secretOf.webhook(agentId));
    const outcome = await callWebhook({
      provider,
      webhookUrl,
      webhookToken: token,
      text,
      letIn: () => letInForCall(this.db, agentId, provider, webhookToken),
    });
    const problem = outcome.result === "started" ? null : outcome.problem;
    await this.db.update(agentConnection).set({ problem }).where(isThis);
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
    const ids = changed.map(({ id }) => id);
    if (change.state === "failed") await this.tellOfFailed(ids);
    await this.sync.refresh(ids);
  }

  private async findConnection(ownerId: string) {
    const [found] = await this.db
      .select({
        agentId: agentConnection.agentId,
        name: actor.name,
        provider: agentConnection.provider,
        webhookUrl: agentConnection.webhookUrl,
        webhookToken: agentConnection.webhookToken,
        lastCalledAt: agentConnection.lastCalledAt,
        answeredAt: agentConnection.answeredAt,
        problem: agentConnection.problem,
        hasToken: sql<boolean>`${actor.tokenHash} is not null`,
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

/**
 * A file somebody has just dropped may still be on its way, or not read yet. After a while Claude is called anyway, and says
 * what is missing.
 */
const isReadable = sql`not exists (
  select from ${run}
  join ${entity} "started" on "started"."id" = ${run.id}
  join ${file} on ${file.id} = ${run.aboutId}
  left join ${blob} on ${blob.hash} = ${file.hash}
  where ${run.id} = ${agentRequest.entityId}
    and coalesce(${blob.state}::text, 'missing') not in ('done', 'failed')
    and "started"."created_at" > now() - ${FILE_MINUTES} * interval '1 minute')`;

/**
 * Automations of one person run one after the other, so that it is always clear which of them something came out of, see
 * `causesOf`. `states` are those in which another one is before it.
 */
const isTurn = (...states: RequestState[]) => sql`not exists (
  select from ${run} "own", ${run} "other"
  join "agent_request" "before" on "before"."entity_id" = "other"."id"
  where "own"."id" = ${agentRequest.entityId}
    and "other"."id" <> ${agentRequest.entityId}
    and "before"."agent_id" = ${agentRequest.agentId}
    and "before"."state"::text in (${sql.join(
      states.map((state) => sql`${state}`),
      sql`, `,
    )}))`;

/** Called like its provider, unless its person has chosen another name. */
const nameAfter = (tx: Transaction, agentId: string, provider: AgentProvider) =>
  tx
    .update(actor)
    .set({ name: agentNames[provider] })
    .where(and(eq(actor.id, agentId), inArray(actor.name, Object.values(agentNames))));

/** Whoever has not come for months has to be let in again. */
const canComeBack = (db: Database) =>
  exists(
    db
      .select()
      .from(agentToken)
      .where(
        and(
          eq(agentToken.grantId, agentGrant.id),
          eq(agentToken.kind, "refresh"),
          gt(agentToken.expiresAt, sql`now()`),
        ),
      ),
  );

const openStates = ({ state }: { state?: RequestState }): RequestState[] =>
  state === "failed" ? ["waiting", "called", "working"] : ["waiting"];
