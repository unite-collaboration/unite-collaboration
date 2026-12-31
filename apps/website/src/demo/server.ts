import {
  type Actor,
  allRelations,
  callsAgent,
  combine,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityVersion,
  entityDefinitions,
  type Focus,
  isFor,
  type LiveMessage,
  linksOf,
  type Mutation,
  type MutationResult,
  missingFor,
  type Presence,
  type PullResponse,
  parseMutation,
  SETTINGS_ID,
  statusOf,
  type VersionChanges,
} from "@unite/contracts";

import { manifestOf, pagesOf } from "./assets";

interface Saved {
  /** Place in the feed. Whatever changed last comes last. */
  number: number;
  entity: Entity;
}

/** What somebody connects with. The sync client takes `fetch` and `openSocket` as they are. */
export interface Connection {
  fetch: typeof fetch;
  openSocket: (url: string) => WebSocket;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/**
 * Stands in for the server of unite, in the memory of this page. It speaks the same protocol, so that the
 * components and the sync client of the app run here unchanged. It only knows what the parts on this
 * website need: no accounts, no files, a simple history, and everybody sees everything.
 */
export class DemoServer {
  private readonly epoch = crypto.randomUUID();
  private readonly saved = new Map<string, Saved>();
  private readonly erased = new Map<string, number>();
  /** What was written in texts, one update after the other. */
  private readonly edits: { number: number; entityId: string; update: string }[] = [];
  /** What each record was, the latest first. */
  private readonly versions = new Map<string, EntityVersion[]>();
  private readonly sessions = new Map<string, Presence>();
  private readonly listeners = new Set<(message: LiveMessage) => void>();
  private number = 0;

  constructor(
    readonly actors: Actor[],
    seed: Entity[],
    texts: ReadonlyMap<string, string> = new Map(),
  ) {
    for (const entity of seed) {
      this.save(entity);
      this.keepVersion(entity, "create", entity.createdBy, Object.keys(entity.data));
    }
    for (const [entityId, update] of texts) this.write(entityId, update);
  }

  get<T extends Entity["type"]>(id: string): Entity<T> | undefined {
    return this.saved.get(id)?.entity as Entity<T> | undefined;
  }

  /** How often somebody has written to a conversation. */
  countOf(actorId: string, conversationId: string) {
    return [...this.saved.values()].filter(
      ({ entity: { type, data, createdBy } }) =>
        type === "message" &&
        createdBy === actorId &&
        (data as EntityDataByType["message"]).conversationId === conversationId,
    ).length;
  }

  /** Does what an actor asks for, and tells everybody. */
  change(actorId: string, mutation: Mutation) {
    const result = this.apply(actorId, mutation);
    this.tell({ event: "changed", data: null });
    return result;
  }

  /** Changes what only the server knows, such as how far Claude has got. */
  note(id: string, request: NonNullable<Entity["request"]>) {
    const entity = this.get(id);
    if (!entity) return;
    this.save({ ...entity, request });
    this.tell({ event: "changed", data: null });
  }

  /** Shows where somebody is. Without `focus`, they leave. */
  place(sessionId: string, actorId: string, focus?: Focus | null) {
    if (focus === undefined) {
      this.sessions.delete(sessionId);
      return this.tell({ event: "left", data: { sessionId } });
    }
    const presence = { sessionId, actorId, focus, place: null };
    this.sessions.set(sessionId, presence);
    this.tell({ event: "moved", data: presence });
  }

  connect(actorId: string): Connection {
    return {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/sync/pull")) {
          const cursor = Number(url.searchParams.get("cursor"));
          return json(this.pull(url.searchParams.get("epoch") === this.epoch ? cursor : 0));
        }
        if (url.pathname.endsWith("/sync/push")) {
          const { mutations } = JSON.parse(String(init?.body)) as { mutations: Mutation[] };
          const results = mutations.map((mutation) => this.apply(actorId, mutation));
          this.tell({ event: "changed", data: null });
          return json({ results });
        }
        return json({ message: "This is not part of the demo." }, 404);
      },
      openSocket: () => this.openSocket(actorId),
    };
  }

  private openSocket(actorId: string) {
    const sessionId = crypto.randomUUID();
    const send = (message: LiveMessage) =>
      setTimeout(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.onmessage?.({ data: JSON.stringify(message) });
        }
      });
    const close = () => {
      if (socket.readyState === WebSocket.CLOSED) return;
      socket.readyState = WebSocket.CLOSED;
      this.listeners.delete(send);
      this.place(sessionId, actorId);
      setTimeout(() => socket.onclose?.({ code: 1006 }));
    };
    const socket = {
      readyState: WebSocket.CONNECTING as number,
      onmessage: null as ((event: { data: string }) => void) | null,
      onclose: null as ((event: { code: number }) => void) | null,
      close,
      send: (text: string) => {
        const { event, data } = JSON.parse(text) as { event: string; data: Focus | null };
        if (event === "focus") this.place(sessionId, actorId, data);
      },
    };
    setTimeout(() => {
      socket.readyState = WebSocket.OPEN;
      this.listeners.add(send);
      send({ event: "welcome", data: { sessionId, actorId } });
      send({ event: "presence", data: [...this.sessions.values()] });
    });
    return socket as unknown as WebSocket;
  }

  private tell(message: LiveMessage) {
    for (const send of this.listeners) send(message);
  }

  private pull(cursor: number): PullResponse {
    const isNew = (number: number) => number > cursor;
    return {
      epoch: this.epoch,
      reset: cursor === 0,
      cursor: this.number,
      more: false,
      entities: [...this.saved.values()]
        .filter(({ number }) => isNew(number))
        .sort((a, b) => a.number - b.number)
        .map(({ entity }) => entity),
      erased: [...this.erased].filter(([, number]) => isNew(number)).map(([id]) => id),
      edits: this.edits
        .filter(({ number }) => isNew(number))
        .map(({ entityId, update }) => ({ entityId, update })),
      actors: this.actors,
    };
  }

  private save(entity: Entity) {
    this.saved.set(entity.id, { number: ++this.number, entity });
  }

  private write(entityId: string, update: string) {
    this.edits.push({ number: ++this.number, entityId, update });
  }

  /** What the app asks a server for outside of the sync. `undefined` for all that a website cannot have. */
  answer(method: string, path: string): unknown {
    if (method !== "GET") return undefined;
    const [, section, id, part, version] = path.split("/").slice(1);
    if (section === "entities" && id && part === "history") {
      const versions = this.versions.get(id) ?? [];
      if (!version) return versions;
      const at = versions.findIndex((each) => each.version === Number(version));
      return at < 0 ? undefined : changesBetween(versions[at + 1], versions[at] as EntityVersion);
    }
    if (section === "account") return id ? [] : { account: null };
    if (section === "agent") return { connection: null };
    if (section === "library") return [];
    if (section === "releases" && id && !part) return manifestOf(id);
    if (section === "assets" && id && part === "pages") return pagesOf(this.get<"asset">(id));
    return undefined;
  }

  private keepVersion(
    { id, version, updatedAt, data }: Entity,
    operation: EntityVersion["operation"],
    actorId: string,
    fields: string[],
  ) {
    const entry = { version, operation, changes: [{ actorId, fields }], data };
    const all = this.versions.get(id) ?? [];
    this.versions.set(id, [{ ...entry, startedAt: updatedAt, endedAt: updatedAt }, ...all]);
  }

  private apply(actorId: string, input: Mutation): MutationResult {
    const { id } = input;
    try {
      this.carryOut(actorId, parseMutation(input));
      return { id, status: "applied" };
    } catch (error) {
      return { id, status: "rejected", reason: error instanceof Error ? error.message : "" };
    }
  }

  private carryOut(actorId: string, mutation: Mutation) {
    const { entityId, type } = mutation;
    const now = new Date().toISOString();
    const before = this.get(entityId);
    if (mutation.op === "create") {
      if (before) return;
      const data = { ...entityDefinitions[type].defaults, ...mutation.data } as EntityData;
      this.save({
        id: entityId,
        type,
        version: 1,
        createdBy: actorId,
        createdAt: now,
        updatedBy: actorId,
        updatedAt: now,
        deleted: false,
        data: type === "proposal" ? ({ ...data, ...this.nextNumber() } as EntityData) : data,
        ...this.requestFor(actorId, data),
      });
      this.keepVersion(this.get(entityId) as Entity, "create", actorId, Object.keys(mutation.data));
      this.startFor(actorId, this.get(entityId) as Entity);
      return;
    }
    if (!before) throw new Error("It no longer exists");
    if (mutation.op === "edit") {
      this.write(entityId, mutation.update);
      this.save({ ...before, updatedAt: now, updatedBy: actorId });
      return;
    }
    const touched = { version: before.version + 1, updatedAt: now, updatedBy: actorId };
    if (mutation.op === "update") {
      if (before.deleted) throw new Error("It was deleted meanwhile");
      const data = combine(type, before.data, mutation.data, now);
      const missing = missingFor(type, data, before.data);
      if (missing) throw new Error(missing.message);
      this.save({ ...before, ...touched, data, ...this.requestFor(actorId, data, before.data) });
      if (type === "task") this.followQuestion(this.get(entityId) as Entity<"task">);
      this.startFor(actorId, this.get(entityId) as Entity, before);
      this.keepVersion(
        { ...before, ...touched, data },
        "update",
        actorId,
        Object.keys(mutation.data),
      );
    }
    if (mutation.op === "delete" && !before.deleted) {
      this.save({ ...before, ...touched, deleted: true });
      for (const part of this.partsOf(entityId)) {
        if (!part.deleted) this.save({ ...part, deleted: true, deletedWith: entityId });
      }
      if (type === "task") this.followQuestion(this.get(entityId) as Entity<"task">);
    }
    if (mutation.op === "restore") {
      const { deletedWith: _, ...rest } = before;
      this.save({ ...rest, ...touched, deleted: false });
      for (const part of this.partsOf(entityId)) {
        if (part.deletedWith !== entityId) continue;
        const { deletedWith: _with, ...alone } = part;
        this.save({ ...alone, deleted: false });
      }
      if (type === "task") this.followQuestion(this.get(entityId) as Entity<"task">);
    }
    if (mutation.op === "erase") {
      for (const { id } of [before, ...this.partsOf(entityId)]) {
        this.saved.delete(id);
        this.erased.set(id, ++this.number);
      }
    }
  }

  /** Everything that goes into the trash together with it, see `relations.ts` in the contracts. */
  private partsOf(id: string): Entity[] {
    const isPart = (entity: Entity) =>
      linksOf(entity).some((link) => link.id === id && link.kind !== "link");
    const types = new Set(allRelations.filter(({ kind }) => kind !== "link").map((r) => r.type));
    return [...this.saved.values()]
      .map(({ entity }) => entity)
      .filter((entity) => types.has(entity.type) && isPart(entity))
      .flatMap((entity) => [entity, ...this.partsOf(entity.id)]);
  }

  private nextNumber() {
    const settings = this.get<"settings">(SETTINGS_ID);
    const number = settings?.data.nextProposalNumber ?? 1;
    if (settings) {
      this.save({ ...settings, data: { ...settings.data, nextProposalNumber: number + 1 } });
    }
    return { number };
  }

  /** What somebody makes or moves on sets off those of their automations that are for that. */
  private startFor(actorId: string, { id, type, data }: Entity, before?: Entity) {
    if ("targetId" in data && data.targetId) return;
    const status = statusOf(type, data);
    const isMoved = status !== undefined && status !== (before && statusOf(type, before.data));
    for (const { entity } of [...this.saved.values()]) {
      if (entity.type !== "automation" || entity.deleted || entity.createdBy !== actorId) continue;
      const automation = entity.data as EntityDataByType["automation"];
      const isDue =
        automation.occasion === "on_create"
          ? !before
          : automation.occasion === "on_status" && isMoved && automation.reaches === status;
      if (!isDue || !automation.startsItself || !isFor(automation, { type, data })) continue;
      this.carryOut(actorId, {
        id: crypto.randomUUID(),
        op: "create",
        type: "run",
        entityId: crypto.randomUUID(),
        data: { automationId: entity.id, aboutId: id, byItself: true },
      });
    }
  }

  /** Claude goes on as soon as the task it has asked with is done. */
  private followQuestion({ id, data: { status }, deleted }: Entity<"task">) {
    const run = [...this.saved.values()].find(({ entity }) => entity.request?.taskId === id);
    const request = run?.entity.request;
    if (!request || (request.state !== "done" && request.state !== "waiting")) return;
    const { needsYou, ...rest } = request;
    const isOpen = !deleted && status !== "done";
    if (isOpen === Boolean(needsYou)) return;
    const next = isOpen
      ? { ...rest, state: "done" as const, needsYou: true }
      : { ...rest, state: deleted ? ("done" as const) : ("waiting" as const) };
    this.save({ ...run.entity, request: next });
  }

  /** Calls the Claude of whoever writes to it, gives it a task or starts an automation. */
  private requestFor(actorId: string, data: EntityData, before?: EntityData) {
    const agent = this.actors.find(({ ownerId }) => ownerId === actorId);
    if (!agent) return {};
    const assigneeOf = (each?: EntityData) => (each as EntityDataByType["task"])?.assigneeId;
    const isMention = !before && "body" in data && callsAgent(data.body, agent.name);
    const isTask = assigneeOf(data) === agent.id && assigneeOf(before) !== agent.id;
    const isRun = "automationId" in data && !before;
    if (!isMention && !isTask && !isRun) return {};
    return {
      request: { agentId: agent.id, state: "waiting", problem: null, sessionUrl: null },
    } satisfies Pick<Entity, "request">;
  }

  /** What Claude has been asked to do and has not begun. */
  get requests(): Entity[] {
    return [...this.saved.values()]
      .map(({ entity }) => entity)
      .filter((entity) => !entity.deleted && entity.request?.state === "waiting");
  }
}

/** Field by field, without comparing the words in them: that is done by the real server. */
function changesBetween(before: EntityVersion | undefined, after: EntityVersion): VersionChanges {
  const words = (value: unknown) =>
    value === null || value === undefined ? "" : typeof value === "string" ? value : String(value);
  const contentOf = (version: EntityVersion | undefined, field: string) =>
    words((version?.data as unknown as Record<string, unknown> | undefined)?.[field]);
  const fields = after.changes
    .flatMap((change) => change.fields)
    .map((field) => {
      const [removed, added] = [contentOf(before, field), contentOf(after, field)];
      return {
        field,
        parts: [
          ...(removed ? [{ text: removed, kind: "removed" as const }] : []),
          ...(added ? [{ text: added, kind: "added" as const }] : []),
        ],
      };
    })
    .filter(({ parts }) => parts.length);
  return { fields, blocks: [] };
}
