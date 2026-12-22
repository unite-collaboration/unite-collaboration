import {
  type Actor,
  type CreateData,
  type Entity,
  type EntityData,
  type EntityType,
  entityDefinitions,
  type Focus,
  fileUrl,
  type LiveMessage,
  MAX_FILE_BYTES,
  type Mutation,
  type Presence,
  type PullResponse,
  type PushResponse,
  parseMutation,
  previewUrl,
  type RelatedResult,
  type SearchHit,
  type SearchResult,
  type TypeWithBody,
  type UpdateData,
} from "@unite/contracts";
import { Body } from "./body.js";
import { searchLocally, toPlainText } from "./search.js";
import { type QueuedMutation, type RejectedMutation, type Snapshot, Store } from "./store.js";

const BATCH_SIZE = 200;
/** Reverse proxies often refuse more than 1 MB. A single change always fits. */
const MAX_REQUEST_BYTES = 900_000;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 15_000;
/** Safety net, should a notification about changes ever get lost. */
const POLL_MS = 30_000;
const UNAUTHORIZED = 4401;

/** An entity including local changes that are still waiting to be sent. */
export type LocalEntity<T extends EntityType = EntityType> = Entity<T> & { pending: boolean };

export type SyncStatus = "offline" | "online" | "signed-out";

export interface SyncClientOptions {
  /** Origin of the server, such as `https://unite.example.org`. */
  url: string;
  actorId: string;
  /** Replaceable for tests and for clients that authenticate without cookies. */
  fetch?: typeof fetch;
  openSocket?: (url: string) => WebSocket;
}

/** How much of the files somebody opened stays on the device, to have them without a connection. */
const FILE_CACHE_BYTES = 500_000_000;

class SignedOutError extends Error {}
export class FileTooLargeError extends Error {
  override name = "FileTooLargeError";
}

/**
 * The local copy of the workspace. Reads are synchronous and come from memory, writes go to
 * IndexedDB first and to the server whenever it can be reached.
 *
 * The visible state is always: what the server sent, plus the queued local changes on top. A change
 * leaves the queue only after its effect was pulled, so nothing flickers back in between.
 */
export class SyncClient {
  private base = new Map<string, Entity>();
  private queue: QueuedMutation[] = [];
  private view = new Map<string, LocalEntity>();
  private rejectedMutations: RejectedMutation[] = [];
  private actorList: Actor[] = [];
  private presenceList: Presence[] = [];
  private resetCount = 0;
  private currentStatus: SyncStatus = "offline";
  /** Counts changes to the state above, to notice when a read from disk is already outdated. */
  private revision = 0;

  private readonly bodies = new Map<Body, string>();
  private readonly listeners = new Set<() => void>();
  private readonly tabs: BroadcastChannel;
  private socket: WebSocket | undefined;
  private focus: Focus | null = null;
  private ownSessionId: string | undefined;

  private uploading = false;
  private uploadAgain = false;
  private uploadError: string | undefined;
  /** Spares looking through all files after every sync. */
  private mayHaveUploads = true;

  private syncing = false;
  private syncAgain = false;
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private socketTimer: ReturnType<typeof setTimeout> | undefined;
  private syncFailures = 0;
  private socketFailures = 0;
  private closed = false;

  private constructor(
    private readonly store: Store,
    private readonly options: SyncClientOptions,
    name: string,
  ) {
    this.tabs = new BroadcastChannel(name);
    this.tabs.onmessage = () => void this.reload();
  }

  static async open(options: SyncClientOptions): Promise<SyncClient> {
    // One database per server and person, so that a shared computer never mixes them up.
    const name = `unite:${new URL(options.url).host}:${options.actorId}`;
    const client = new SyncClient(await Store.open(name), options, name);
    await client.reload();
    client.connect();
    client.requestSync();
    return client;
  }

  // Reading

  get(id: string): LocalEntity | undefined {
    const found = this.view.get(id);
    return found?.deleted ? undefined : found;
  }

  list<T extends EntityType>(type: T): LocalEntity<T>[] {
    return [...this.view.values()].filter(
      (entity): entity is LocalEntity<T> => entity.type === type && !entity.deleted,
    );
  }

  get status() {
    return this.currentStatus;
  }

  get pendingCount() {
    return this.queue.length;
  }

  /** Changes the server refused, for example because the record was deleted meanwhile. */
  get rejected(): readonly RejectedMutation[] {
    return this.rejectedMutations;
  }

  get actors(): readonly Actor[] {
    return this.actorList;
  }

  /** Grows when everything was loaded anew. Texts opened before that are no longer up to date. */
  get resets() {
    return this.resetCount;
  }

  /** Everyone else who is here, people and agents alike. */
  get presence(): readonly Presence[] {
    return this.presenceList.filter((presence) => presence.sessionId !== this.ownSessionId);
  }

  /** Why files that were added here do not reach the server, if there is a problem. */
  get uploadProblem() {
    return this.uploadError;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // Writing. Each method resolves once the change is stored on this device.

  async create<T extends EntityType>(type: T, data: CreateData<T>): Promise<string> {
    const entityId = crypto.randomUUID();
    await this.mutate({ id: crypto.randomUUID(), op: "create", type, entityId, data } as Mutation);
    return entityId;
  }

  /** Keeps the file on this device and uploads it as soon as there is a connection. */
  async addFile(file: Blob & { name: string }, targetId: string | null = null): Promise<string> {
    if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError();
    const content = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", content);
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const key = `content:${hash}`;
    const known = await this.store.readFile(key);
    if (!known) {
      // A copy: the original may be moved or changed before it is uploaded.
      const blob = new Blob([content], { type: file.type });
      const added = { key, blob, size: file.size, uploaded: false, usedAt: Date.now() };
      await this.store.putFile(added);
      this.mayHaveUploads = true;
    }
    const name = file.name.trim().slice(0, 300) || "Unnamed";
    const mimeType = file.type.slice(0, 200) || "application/octet-stream";
    return this.create("file", { name, targetId, hash, size: file.size, mimeType });
  }

  /**
   * The content of a file, or a small picture of it. Loaded once and then kept, so that it can be
   * opened again without a connection. Undefined if it is not to be had right now.
   */
  async readFile(id: string, kind: "content" | "preview" = "content"): Promise<Blob | undefined> {
    const entity = this.view.get(id) as LocalEntity<"file"> | undefined;
    if (!entity) return undefined;
    const key = `${kind}:${entity.data.hash}`;
    const known = await this.store.readFile(key);
    // The type is what whoever added the file said. Only pictures and the like may be shown as such.
    if (known) return known.blob.slice(0, known.size, safeType(known.blob.type));
    if (kind === "preview" ? !entity.content?.preview : entity.content?.state === "missing") {
      return undefined;
    }
    const url = kind === "content" ? fileUrl(id) : previewUrl(id);
    const send = this.options.fetch ?? fetch;
    const response = await send(`${this.options.url}${url}`).catch(() => undefined);
    if (!response?.ok) return undefined;
    const loaded = await response.blob();
    const file = { key, blob: loaded, size: loaded.size, uploaded: true, usedAt: Date.now() };
    await this.store.putFile(file);
    await this.store.trimFiles(FILE_CACHE_BYTES);
    return loaded;
  }

  /** Asks the server, and looks through what is on this device if there is no connection. */
  async search(text: string): Promise<SearchResult & { offline: boolean }> {
    try {
      const query = new URLSearchParams({ text });
      return { ...(await this.request<SearchResult>(`search?${query}`)), offline: false };
    } catch {
      return { matches: await this.searchHere(text), offline: true };
    }
  }

  /** Things about the same subject in other words. Only the server can tell. */
  async related(text: string): Promise<RelatedResult> {
    const query = new URLSearchParams({ text });
    return this.request<RelatedResult>(`search/related?${query}`).catch(() => ({
      available: false,
      related: [],
    }));
  }

  update<T extends EntityType>(type: T, entityId: string, data: UpdateData<T>): Promise<void> {
    return this.mutate({ id: crypto.randomUUID(), op: "update", type, entityId, data } as Mutation);
  }

  delete(type: EntityType, entityId: string): Promise<void> {
    return this.mutate({ id: crypto.randomUUID(), op: "delete", type, entityId });
  }

  /** The restored content appears after the next sync: old versions live on the server. */
  restore(type: EntityType, entityId: string, version: number): Promise<void> {
    return this.mutate({ id: crypto.randomUUID(), op: "restore", type, entityId, version });
  }

  /** Opens the text of an entity for reading and writing. Close it when done. */
  async openBody(type: TypeWithBody, entityId: string): Promise<Body> {
    const save = (update: string) => {
      // Do not bring back what was deleted while the last words were on their way.
      if (!this.get(entityId)) return Promise.resolve();
      return this.mutate({ id: crypto.randomUUID(), op: "edit", type, entityId, update });
    };
    const body: Body = new Body(save, () => this.bodies.delete(body));
    // Listed before reading, so that nothing arriving in between is missed.
    this.bodies.set(body, entityId);
    body.receive(await this.store.readBody(entityId));
    return body;
  }

  async dismissRejected(mutationId: string) {
    await this.store.dismissRejected(mutationId);
    this.announce();
    await this.reload();
  }

  setFocus(focus: Focus | null) {
    this.focus = focus;
    this.sendFocus();
  }

  close() {
    this.closed = true;
    clearTimeout(this.syncTimer);
    clearTimeout(this.socketTimer);
    this.socket?.close();
    this.tabs.close();
    this.store.close();
  }

  private async searchHere(text: string): Promise<SearchHit[]> {
    const texts = new Map<string, string>();
    for (const { id } of this.list("document")) {
      texts.set(id, toPlainText(await this.store.readBody(id)));
    }
    const entities = [...this.view.values()].filter(({ deleted }) => !deleted);
    return searchLocally(entities, texts, text);
  }

  // Local state

  private async mutate(mutation: Mutation) {
    const valid = parseMutation(mutation);
    const queued = await this.store.enqueue(valid);
    this.revision++;
    const index = this.queue.findIndex(({ position }) => position === queued.position);
    if (index >= 0) this.queue[index] = queued;
    else {
      this.queue.push(queued);
      // Calls may finish out of order, but the queue is sent in the order of its positions.
      this.queue.sort((a, b) => a.position - b.position);
    }
    this.project(valid.entityId);
    this.notify();
    this.announce();
    this.requestSync();
  }

  /** Reads everything from disk, at the start and after another tab changed something. */
  private async reload() {
    let snapshot: Snapshot;
    let revision: number;
    do {
      if (this.closed) return;
      revision = this.revision;
      snapshot = await this.store.read();
    } while (revision !== this.revision);
    this.revision++;
    this.base = new Map(snapshot.entities.map((entity) => [entity.id, entity]));
    this.queue = snapshot.queue;
    this.rejectedMutations = snapshot.rejected;
    this.actorList = snapshot.actors;
    this.projectAll();
    this.notify();
    for (const [body, entityId] of this.bodies) {
      if (this.closed) return;
      body.receive(await this.store.readBody(entityId));
    }
  }

  /** Takes over what `Store.applyPull` has just stored. */
  private showPage(page: PullResponse) {
    this.revision++;
    this.actorList = page.actors;
    if (page.reset) {
      this.base.clear();
      this.resetCount++;
    }
    for (const entity of page.entities) this.base.set(entity.id, entity);
    if (page.reset) this.projectAll();
    else for (const { id } of page.entities) this.project(id);
    for (const [body, entityId] of this.bodies) {
      body.receive(
        page.edits.filter((edit) => edit.entityId === entityId).map(({ update }) => update),
      );
    }
    this.notify();
  }

  /** Takes over what `Store.settle` has just stored. */
  private showSettled(batch: QueuedMutation[], rejected: RejectedMutation[]) {
    this.revision++;
    const settled = new Set(batch.map(({ mutation }) => mutation.id));
    this.queue = this.queue.filter(({ mutation }) => !settled.has(mutation.id));
    this.rejectedMutations = [...this.rejectedMutations, ...rejected];
    for (const id of new Set(batch.map(({ mutation }) => mutation.entityId))) this.project(id);
    this.notify();
  }

  private projectAll() {
    this.view = new Map();
    for (const [id, entity] of this.base) this.view.set(id, { ...entity, pending: false });
    for (const id of new Set(this.queue.map(({ mutation }) => mutation.entityId))) this.project(id);
  }

  /** Recomputes one entity from the server's state and the queued changes. */
  private project(id: string) {
    let entity = this.base.get(id);
    let pending = false;
    for (const { mutation } of this.queue) {
      if (mutation.entityId !== id) continue;
      entity = applyLocally(entity, mutation, this.options.actorId);
      pending = true;
    }
    if (entity) this.view.set(id, { ...entity, pending });
    else this.view.delete(id);
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  /** Tells other tabs to reload. */
  private announce() {
    if (!this.closed) this.tabs.postMessage(null);
  }

  private setStatus(status: SyncStatus) {
    if (this.currentStatus === status) return;
    this.currentStatus = status;
    this.notify();
  }

  // Synchronisation

  /** Starts a sync now, or right after the running one. */
  requestSync = () => {
    if (this.closed) return;
    if (this.syncing) {
      this.syncAgain = true;
      return;
    }
    clearTimeout(this.syncTimer);
    void this.runSync();
  };

  private async runSync() {
    this.syncing = true;
    let delay = POLL_MS;
    try {
      do {
        this.syncAgain = false;
        await this.push();
        await this.pull();
      } while (this.syncAgain && !this.closed);
      this.syncFailures = 0;
      this.setStatus("online");
      void this.uploadFiles();
    } catch (error) {
      if (this.closed) return;
      this.setStatus(error instanceof SignedOutError ? "signed-out" : "offline");
      delay = backoff(this.syncFailures++);
    } finally {
      this.syncing = false;
      if (!this.closed) this.syncTimer = setTimeout(this.requestSync, delay);
    }
  }

  private async push() {
    for (;;) {
      const batch = limitSize(await this.store.nextBatch(BATCH_SIZE));
      if (!batch.length) return;
      const { results } = await this.request<PushResponse>("sync/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mutations: batch.map(({ mutation }) => mutation) }),
      });
      await this.pull();
      this.showSettled(batch, await this.store.settle(batch, results));
      this.announce();
    }
  }

  /** Runs beside the sync, so that a large file does not hold up anything else. */
  private async uploadFiles() {
    if (this.uploading) {
      this.uploadAgain = true;
      return;
    }
    this.uploading = true;
    try {
      this.uploadAgain = false;
      for (const { key, blob } of await this.filesToUpload()) {
        const hash = key.slice("content:".length);
        const send = this.options.fetch ?? fetch;
        const response = await send(`${this.options.url}/api/blobs/${hash}`, {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: blob,
        });
        if (!response.ok) throw new Error(await reasonOf(response));
        await this.store.markUploaded(key);
        if (this.closed) return;
        this.setUploadProblem(undefined);
      }
      this.setUploadProblem(undefined);
    } catch (error) {
      // The next sync tries again. Without a connection there is no need to say anything.
      if (this.closed) return;
      const offline = error instanceof TypeError;
      this.setUploadProblem(offline || !(error instanceof Error) ? undefined : error.message);
    } finally {
      this.uploading = false;
    }
    // Something was added meanwhile.
    if (this.uploadAgain) await this.uploadFiles();
  }

  /** Also what the server has lost, for example because it was restored from an older backup. */
  private async filesToUpload() {
    const missing = new Set<string>();
    for (const { data, content } of this.base.values()) {
      if ("hash" in data && content?.state === "missing") missing.add(`content:${data.hash}`);
    }
    if (!missing.size && !this.mayHaveUploads) return [];
    // Reset before reading: a file added during that sets it again.
    this.mayHaveUploads = false;
    const files = await this.store.listFiles();
    if (files.some(({ uploaded }) => !uploaded)) this.mayHaveUploads = true;
    return files.filter(({ key, uploaded }) => !uploaded || missing.has(key));
  }

  private setUploadProblem(problem: string | undefined) {
    if (this.uploadError === problem) return;
    this.uploadError = problem;
    this.notify();
  }

  private async pull() {
    for (let more = true; more; ) {
      const from = await this.store.progress();
      const query = new URLSearchParams({ cursor: String(from?.cursor ?? 0) });
      if (from) query.set("epoch", from.epoch);
      const page = await this.request<PullResponse>(`sync/pull?${query}`);
      const stored = await this.store.applyPull(from, page);
      more = page.more || !stored;
      const news =
        page.reset ||
        page.entities.length ||
        JSON.stringify(page.actors) !== JSON.stringify(this.actorList);
      if (!stored || !news) continue;
      this.showPage(page);
      this.announce();
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const send = this.options.fetch ?? fetch;
    const response = await send(`${this.options.url}/api/${path}`, init);
    if (response.status === 401) throw new SignedOutError();
    if (!response.ok) throw new Error(`${path} failed with ${response.status}`);
    return (await response.json()) as T;
  }

  // Live connection: tells when to sync, and who is looking at what.

  private connect() {
    const url = `${this.options.url.replace(/^http/, "ws")}/api/live`;
    const socket = this.options.openSocket?.(url) ?? new WebSocket(url);
    this.socket = socket;
    socket.onmessage = (event) => this.receive(JSON.parse(String(event.data)) as LiveMessage);
    socket.onclose = (event) => {
      if (this.closed) return;
      this.presenceList = [];
      this.ownSessionId = undefined;
      this.notify();
      if (event.code === UNAUTHORIZED) this.setStatus("signed-out");
      this.socketTimer = setTimeout(() => this.connect(), backoff(this.socketFailures++));
    };
  }

  private receive(message: LiveMessage) {
    if (message.event === "presence") {
      this.presenceList = message.data;
      this.notify();
      return;
    }
    if (message.event === "welcome") {
      this.socketFailures = 0;
      this.ownSessionId = message.data.sessionId;
      this.sendFocus();
    }
    // Something may have changed while the connection was down, so "welcome" syncs as well.
    this.requestSync();
  }

  private sendFocus() {
    if (this.ownSessionId && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ event: "focus", data: this.focus }));
    }
  }
}

/** A proxy in between answers with a page of its own, for example if it does not take large files. */
async function reasonOf(response: Response) {
  const answer: unknown = await response.json().catch(() => undefined);
  if (answer && typeof answer === "object" && "message" in answer) return String(answer.message);
  return `The server answered with ${response.status}`;
}

/** A web page in a file must never run with the rights of this app. */
const safeType = (type: string) =>
  /^(image|audio|video)\/|^application\/pdf$/.test(type) ? type : "application/octet-stream";

/** The longest start of the batch that fits into one request, but at least one change. */
function limitSize(batch: QueuedMutation[]) {
  const encoder = new TextEncoder();
  let size = 0;
  const end = batch.findIndex(({ mutation }, index) => {
    size += encoder.encode(JSON.stringify(mutation)).length + 1;
    return index > 0 && size > MAX_REQUEST_BYTES;
  });
  return end === -1 ? batch : batch.slice(0, end);
}

/** Mirrors what the server will do, as far as this device can know it. */
function applyLocally(
  entity: Entity | undefined,
  mutation: Mutation,
  actorId: string,
): Entity | undefined {
  const now = new Date().toISOString();
  if (mutation.op === "create") {
    // Already pulled, but not yet removed from the queue.
    if (entity) return entity;
    const data = { ...entityDefinitions[mutation.type].defaults, ...mutation.data } as EntityData;
    return {
      id: mutation.entityId,
      type: mutation.type,
      version: 0,
      createdBy: actorId,
      createdAt: now,
      updatedBy: actorId,
      updatedAt: now,
      deleted: false,
      data,
      ...(mutation.type === "file" && {
        content: { state: "missing", text: "", preview: false },
      }),
    };
  }
  if (!entity) return undefined;
  switch (mutation.op) {
    case "update":
      return { ...entity, data: { ...entity.data, ...mutation.data } as EntityData };
    case "delete":
      return { ...entity, deleted: true };
    case "restore":
    case "edit":
      return { ...entity, deleted: false };
  }
}

/** Exponential, with jitter so that clients do not all return at the same moment. */
function backoff(failures: number) {
  const limit = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** failures);
  return limit * (0.5 + Math.random() / 2);
}
