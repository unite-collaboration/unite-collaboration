import {
  type Actor,
  allRelations,
  callsAgent,
  combine,
  type Entity,
  type EntityData,
  type EntityDataByType,
  entityDefinitions,
  type Focus,
  type LiveMessage,
  linksOf,
  type Mutation,
  type MutationResult,
  type Presence,
  type PullResponse,
  parseMutation,
  SETTINGS_ID,
} from "@unite/contracts";

interface Saved {
  /** Place in the feed. Whatever changed last comes last. */
  number: number;
  entity: Entity;
}

/** What somebody connects with. The sync client takes `fetch` and `openSocket` as they are. */
export interface Connection {
  fetch: typeof fetch;
  openSocket: (url: string) => WebSocket;
  setOnline: (isOnline: boolean) => void;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/**
 * Stands in for the server of unite, in the memory of this page. It speaks the same protocol, so that the
 * components and the sync client of the app run here unchanged. It only knows what the parts on this
 * website need: no accounts, no files, no history, and everybody sees everything.
 */
export class DemoServer {
  private readonly epoch = crypto.randomUUID();
  private readonly saved = new Map<string, Saved>();
  private readonly erased = new Map<string, number>();
  private readonly sessions = new Map<string, Presence>();
  private readonly listeners = new Set<(message: LiveMessage) => void>();
  private number = 0;

  constructor(
    readonly actors: Actor[],
    seed: Entity[],
  ) {
    for (const entity of seed) this.save(entity);
  }

  get<T extends Entity["type"]>(id: string): Entity<T> | undefined {
    return this.saved.get(id)?.entity as Entity<T> | undefined;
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
    const presence = { sessionId, actorId, focus };
    this.sessions.set(sessionId, presence);
    this.tell({ event: "moved", data: presence });
  }

  connect(actorId: string): Connection {
    let isOnline = true;
    let hangUp = () => {};
    return {
      setOnline: (next) => {
        isOnline = next;
        if (!next) hangUp();
      },
      fetch: async (input, init) => {
        if (!isOnline) throw new TypeError("No connection");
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
      openSocket: () => {
        const { socket, close } = this.openSocket(actorId, () => isOnline);
        hangUp = close;
        return socket;
      },
    };
  }

  private openSocket(actorId: string, isOnline: () => boolean) {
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
        const { data } = JSON.parse(text) as { data: Focus | null };
        this.place(sessionId, actorId, data);
      },
    };
    setTimeout(() => {
      if (!isOnline()) return close();
      socket.readyState = WebSocket.OPEN;
      this.listeners.add(send);
      send({ event: "welcome", data: { sessionId, actorId } });
      send({ event: "presence", data: [...this.sessions.values()] });
    });
    return { socket: socket as unknown as WebSocket, close };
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
      edits: [],
      actors: this.actors,
    };
  }

  private save(entity: Entity) {
    this.saved.set(entity.id, { number: ++this.number, entity });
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
        data: type === "proposal" ? { ...data, ...this.nextNumber() } : data,
        ...this.requestFor(actorId, data),
      });
      return;
    }
    if (!before) throw new Error("It no longer exists");
    const touched = { version: before.version + 1, updatedAt: now, updatedBy: actorId };
    if (mutation.op === "update") {
      if (before.deleted) throw new Error("It was deleted meanwhile");
      const data = combine(type, before.data, mutation.data, now);
      this.save({ ...before, ...touched, data, ...this.requestFor(actorId, data, before.data) });
    }
    if (mutation.op === "delete" && !before.deleted) {
      this.save({ ...before, ...touched, deleted: true });
      for (const part of this.partsOf(entityId)) {
        if (!part.deleted) this.save({ ...part, deleted: true, deletedWith: entityId });
      }
    }
    if (mutation.op === "restore") {
      const { deletedWith: _, ...rest } = before;
      this.save({ ...rest, ...touched, deleted: false });
      for (const part of this.partsOf(entityId)) {
        if (part.deletedWith !== entityId) continue;
        const { deletedWith: _with, ...alone } = part;
        this.save({ ...alone, deleted: false });
      }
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

  /** Calls the Claude of whoever writes to it, or gives it a task. */
  private requestFor(actorId: string, data: EntityData, before?: EntityData) {
    const agent = this.actors.find(({ ownerId }) => ownerId === actorId);
    if (!agent) return {};
    const assigneeOf = (each?: EntityData) => (each as EntityDataByType["task"])?.assigneeId;
    const isMention = !before && "body" in data && callsAgent(data.body);
    const isTask = assigneeOf(data) === agent.id && assigneeOf(before) !== agent.id;
    if (!isMention && !isTask) return {};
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
