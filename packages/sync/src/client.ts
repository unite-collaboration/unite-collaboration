import {
  type Actor,
  buyerOf,
  type CreateData,
  combine,
  type Entity,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  type Focus,
  inheritedCategory,
  isSearchable,
  type LiveMessage,
  lastPosition,
  linksOf,
  MAX_FILE_BYTES,
  type Mutation,
  mentionsIn,
  nextColor,
  type Presence,
  type PullResponse,
  type PushResponse,
  parseMutation,
  positionAfter,
  type RelatedResult,
  refusalSchema,
  SETTINGS_ID,
  type SearchHit,
  type SearchResult,
  type TypeWithDoc,
  type UpdateData,
  usualTaxCase,
  withClosing,
} from "@unite/contracts";
import { Body } from "./body.js";
import { PresenceBoard, placeKey } from "./presence.js";
import { placeOf, searchLocally, toPlainText } from "./search.js";
import { type QueuedMutation, type RejectedMutation, type Snapshot, Store } from "./store.js";
import { Topics } from "./topics.js";
import { apart, type Change, isSame, UndoSteps, valuesToSet } from "./undo.js";

const BATCH_SIZE = 200;
/** Reverse proxies often refuse more than 1 MB. A single change always fits. */
const MAX_REQUEST_BYTES = 900_000;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 15_000;
/** Safety net, should a notification about changes ever get lost. */
const POLL_MS = 30_000;
const UNAUTHORIZED = 4401;
/** Somebody who has not typed for this long is no longer editing. */
const IDLE_MS = 60_000;
/** Going from one field or page to the next is one step for others, without a moment of being nowhere. */
const SETTLE_MS = 40;

export type Topic =
  EntityType | "trash" | "status" | "presence" | `presence:${string}` | (string & {});

/** An entity including local changes that are still waiting to be sent. */
export type LocalEntity<T extends EntityType = EntityType> = Entity<T> & { pending: boolean };

/** "erased" means that the copy on this device is gone, and that this client is of no more use. */
export type SyncStatus = "offline" | "online" | "signed-out" | "erased";

export interface SyncClientOptions {
  /** Origin of the server, such as `https://unite.example.org`. */
  url: string;
  actorId: string;
  /** Replaceable for tests and for clients that authenticate without cookies. */
  fetch?: typeof fetch;
  openSocket?: (url: string) => WebSocket;
}

class SignedOutError extends Error {}
/** Somebody took the access of this person away. */
class AccessEndedError extends Error {}
/** What a tab tells the others after removing the copy on this device. */
const ERASED = "erased";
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
  private readonly steps = new UndoSteps();
  private isRepeating = false;
  private queue: QueuedMutation[] = [];
  private view = new Map<string, LocalEntity>();
  private rejectedMutations: RejectedMutation[] = [];
  private actorList: Actor[] = [];
  private readonly live = new PresenceBoard();
  /** Answers of `list`, kept until something in them changes. */
  private readonly lists = new Map<string, LocalEntity[]>();
  /** Ids of what was deleted or restored here, as long as the server does not know. */
  private readonly unconfirmed = new Map<string, "delete" | "restore">();
  private resetCount = 0;
  private currentStatus: SyncStatus = "offline";
  private isLoaded = false;
  private hasAnswer = false;
  /** Counts changes to the state above, to notice when a read from disk is already outdated. */
  private revision = 0;

  private readonly bodies = new Map<Body, string>();
  private readonly topics = new Topics();
  private readonly tabs: BroadcastChannel;
  private socket: WebSocket | undefined;
  private focus: Focus | null = null;
  private place: string | null = null;
  private hasOpened = false;
  private isAway = false;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private ownSessionId: string | undefined;

  private mayHaveCopies = true;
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
    this.tabs.onmessage = ({ data }) => {
      if (data !== ERASED) return void this.reload();
      this.close();
      this.setStatus("erased");
    };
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
    return found && !this.isInTrash(found) ? found : undefined;
  }

  /** Whether it is in the trash. False if it was erased, or never existed. */
  isDeleted(id: string) {
    const found = this.view.get(id);
    return found !== undefined && this.isInTrash(found);
  }

  /** The same array as before if nothing in it has changed. */
  list<T extends EntityType>(type: T): readonly LocalEntity<T>[] {
    return this.remember(type, () =>
      [...this.view.values()].filter((entity) => entity.type === type && !this.isInTrash(entity)),
    ) as LocalEntity<T>[];
  }

  /**
   * What was deleted and can still be restored, those that go first at the top. What went into the
   * trash together with something else is not listed, because it also comes back with it.
   */
  get trash(): readonly LocalEntity[] {
    return this.remember("trash", () =>
      [...this.view.values()]
        .filter((entity) => entity.deleted && !entity.deletedWith && isListed(entity.type))
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
    );
  }

  private remember(name: string, read: () => LocalEntity[]) {
    let list = this.lists.get(name);
    if (!list) {
      list = read();
      this.lists.set(name, list);
    }
    return list;
  }

  /** Mirrors `relations.ts`, so that a deleted project takes its tasks along before the server says so. */
  private isInTrash(entity: Entity, seen = new Set<string>()): boolean {
    if (entity.deleted) {
      const root = entity.deletedWith;
      return !root || this.unconfirmed.get(root) !== "restore";
    }
    // Documents can be inside each other for a moment, until the server has decided.
    if (!this.unconfirmed.size || seen.has(entity.id)) return false;
    seen.add(entity.id);
    return linksOf(entity).some(({ id, kind }) => {
      if (kind === "link") return false;
      const whole = this.view.get(id);
      if (!whole) return this.unconfirmed.get(id) === "delete";
      // Members only follow when the other one is deleted. If it was gone before, they stay.
      const follows = kind === "part" || this.unconfirmed.get(id) === "delete" || !whole.deleted;
      return follows && this.isInTrash(whole, seen);
    });
  }

  /** What applies everywhere, such as the currency. */
  get settings(): EntityDataByType["settings"] {
    const found = this.view.get(SETTINGS_ID) as LocalEntity<"settings"> | undefined;
    return found?.data ?? entityDefinitions.settings.defaults;
  }

  get status() {
    return this.currentStatus;
  }

  /**
   * Whether it is still open if this person is signed in, because the server has neither answered nor
   * turned out to be unreachable since this client was opened.
   */
  get isChecking() {
    return !this.hasAnswer;
  }

  /**
   * How far the first loading of the workspace is, or undefined once everything is here. Also set when
   * all of it has to be loaded anew. Until then lists are incomplete, and what is missing may exist.
   */
  get loading(): { received: number; interrupted: boolean } | undefined {
    if (this.isLoaded) return undefined;
    return { received: this.base.size, interrupted: this.syncFailures > 0 };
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
    return this.live.all;
  }

  /**
   * Who is at this record right now, wherever in the app they opened it. With a field, only those who
   * are at that field. The same array as before if nothing has changed.
   */
  presenceAt(entityId: string, field?: string): readonly Presence[] {
    return this.live.at(entityId, field);
  }

  /** Who has a part of the app open, such as `finances`, whatever they are looking at there. */
  presenceIn(place: string): readonly Presence[] {
    return this.live.at(placeKey(place));
  }

  /** Whose copy this is. */
  get actorId() {
    return this.options.actorId;
  }

  /** What others see this person at. */
  get ownFocus(): Focus | null {
    return this.focus;
  }

  /** Why files that were added here do not reach the server, if there is a problem. */
  get uploadProblem() {
    return this.uploadError;
  }

  /** Calls back after any change at all. */
  subscribe(listener: () => void): () => void {
    return this.topics.subscribe("everything", listener);
  }

  /**
   * Calls back only after changes to one thing: the id of an entity, a type for `list`, "trash",
   * "status", or `presence:` with the id of an entity or a `placeKey`. With thousands of records on
   * screen, that way only those that changed are drawn again.
   */
  watch(topic: Topic, listener: () => void): () => void {
    return this.topics.subscribe(topic, listener);
  }

  // Writing. Each method resolves once the change is stored on this device.

  async create<T extends EntityType>(type: T, data: CreateData<T>): Promise<string> {
    const entityId = crypto.randomUUID();
    const known = { ...this.suggest(type, data), ...data };
    const complete = { ...entityDefinitions[type].defaults, ...known } as EntityData;
    const change = { ...known, ...closingOf(type, complete), ...this.mentionsOf(complete) };
    await this.mutate({
      id: crypto.randomUUID(),
      op: "create",
      type,
      entityId,
      data: change,
    } as Mutation);
    this.note({ op: "create", type, entityId });
    return entityId;
  }

  /** What somebody would expect in something new, as far as they left it open. */
  private suggest(type: EntityType, data: object): object {
    if (type === "task") {
      return { position: lastPosition(this.list("task").map((task) => task.data.position)) };
    }
    if (type === "document") {
      return { position: this.lastInside("parentId" in data ? (data.parentId as string) : null) };
    }
    if (type === "category") {
      const { kind } = data as CreateData<"category">;
      const others = this.list("category").filter((each) => each.data.kind === kind);
      const position = lastPosition(others.map((each) => each.data.position));
      return { position, color: nextColor(others.map((each) => each.data)) };
    }
    const categoryId = inheritedCategory(type, data, (id) => this.view.get(id));
    const known = categoryId ? { categoryId } : {};
    if (type === "invoice") return { ...this.termsOf(data), ...known };
    if (type !== "line_item") return known;
    const { proposalId = null, invoiceId = null } = data as Partial<EntityDataByType["line_item"]>;
    const others = this.list("line_item").filter(
      ({ data }) => data.proposalId === proposalId && data.invoiceId === invoiceId,
    );
    const position = lastPosition(others.map((item) => item.data.position));
    return { position, taxRate: this.settings.taxRate };
  }

  /** What an invoice starts with: the same as on the server. */
  private termsOf({ companyId, contactId }: Partial<EntityDataByType["invoice"]>) {
    const company = companyId ? this.view.get(companyId) : undefined;
    const contact = contactId ? this.view.get(contactId) : undefined;
    const buyer = buyerOf(
      company?.data as EntityDataByType["company"] | undefined,
      contact?.data as EntityDataByType["contact"] | undefined,
    );
    const { settings } = this;
    return { paymentDays: settings.paymentDays, taxCase: usualTaxCase(settings, buyer) };
  }

  /** The place after all other documents inside of one, or at the top level. */
  private lastInside(parentId: string | null) {
    const others = this.list("document").filter(({ data }) => data.parentId === parentId);
    return lastPosition(others.map(({ data }) => data.position));
  }

  /** Who is meant by the names in a text is settled when it is written, and not when it is sent. */
  private mentionsOf(data: EntityData, before?: EntityData) {
    if (!("mentions" in data)) return {};
    const known = before && "mentions" in before ? before.mentions : [];
    return { mentions: mentionsIn(data.body, this.actorList, [...data.mentions, ...known]) };
  }

  /**
   * Puts something right after another one in a list that people put in order, or at the top. `siblings`
   * is the whole list, also what a filter hides.
   */
  move(
    type: "task" | "line_item" | "category",
    entityId: string,
    afterId: string | null,
    siblings: readonly LocalEntity<"task" | "line_item" | "category">[],
  ): Promise<void> {
    const others = siblings.filter(({ id }) => id !== entityId);
    return this.update(type, entityId, { position: positionAfter(others, afterId) });
  }

  /** Keeps the file on this device and uploads it as soon as there is a connection. */
  async addFile(file: Blob & { name: string }, targetId: string | null = null): Promise<string> {
    if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError();
    const content = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", content);
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const key = `content:${hash}`;
    // A copy: the original may be moved or changed before it is uploaded. Counts as not uploaded even
    // if it was before: the server may have removed it since.
    const blob = new Blob([content], { type: file.type });
    const added = { key, blob, size: file.size, uploaded: false };
    await this.store.putFile(added);
    this.mayHaveUploads = true;
    const name = file.name.trim().slice(0, 300) || "Unnamed";
    const mimeType = file.type.slice(0, 200) || "application/octet-stream";
    return this.create("file", { name, targetId, hash, size: file.size, mimeType });
  }

  /** The content of a file that was added here, until the server has it. Everything else is only there. */
  async localFile(id: string): Promise<Blob | undefined> {
    const entity = this.view.get(id) as LocalEntity<"file"> | undefined;
    const blob = entity && (await this.store.readFile(`content:${entity.data.hash}`));
    // The type is what whoever added the file said. Only pictures and the like may be shown as such.
    return blob?.slice(0, blob.size, safeType(blob.type));
  }

  /** Asks the server, and looks through what is on this device if there is no connection. */
  async search(text: string, type?: EntityType): Promise<SearchResult & { offline: boolean }> {
    try {
      const query = new URLSearchParams({ text, ...(type && { type }) });
      return { ...(await this.request<SearchResult>(`search?${query}`)), offline: false };
    } catch {
      return { matches: await this.searchHere(text, type), offline: true };
    }
  }

  /** Things about the same subject in other words. Only the server can tell. */
  async related(text: string, type?: EntityType): Promise<RelatedResult> {
    const query = new URLSearchParams({ text, ...(type && { type }) });
    return this.request<RelatedResult>(`search/related?${query}`).catch(() => ({
      available: false,
      related: [],
    }));
  }

  update<T extends EntityType>(type: T, entityId: string, data: UpdateData<T>): Promise<void> {
    const before = this.view.get(entityId)?.data;
    const after = before && ({ ...before, ...data } as EntityData);
    // Whatever moves into another document goes to the end there.
    const isMoved =
      before &&
      after &&
      type === "document" &&
      "parentId" in before &&
      "parentId" in after &&
      before.parentId !== after.parentId &&
      !("position" in data);
    const change = after
      ? {
          ...data,
          ...(isMoved && { position: this.lastInside(after.parentId) }),
          ...closingOf(type, after),
          ...("body" in data && this.mentionsOf(after, before)),
        }
      : data;
    if (before) {
      const old = apart(before);
      const entries = Object.entries(apart(data)).filter(
        ([name, value]) => !isSame(old[name], value),
      );
      if (entries.length) {
        this.note({
          op: "update",
          type,
          entityId,
          before: Object.fromEntries(entries.map(([name]) => [name, old[name]])),
          after: Object.fromEntries(entries),
        });
      }
    }
    return this.mutate({
      id: crypto.randomUUID(),
      op: "update",
      type,
      entityId,
      data: change,
    } as Mutation);
  }

  delete(type: EntityType, entityId: string): Promise<void> {
    this.note({ op: "delete", type, entityId });
    return this.mutate({ id: crypto.randomUUID(), op: "delete", type, entityId });
  }

  /** Removes something in the trash for good. */
  erase(type: EntityType, entityId: string): Promise<void> {
    return this.mutate({ id: crypto.randomUUID(), op: "erase", type, entityId });
  }

  /** The restored content appears after the next sync: old versions live on the server. */
  restore(type: EntityType, entityId: string, version: number): Promise<void> {
    return this.mutate({ id: crypto.randomUUID(), op: "restore", type, entityId, version });
  }

  private note(change: Change) {
    if (!this.isRepeating) this.steps.note(change);
  }

  /**
   * Takes back what somebody did last, and returns what it was about. What others have changed since stays as it is. The next call
   * takes back what was before that.
   */
  undo = () => this.repeat(this.steps.back(), true);
  /** The opposite of `undo`. */
  redo = () => this.repeat(this.steps.again(), false);

  /** What takes something back is no step of its own. A change notes itself before it waits for anything. */
  private silently(run: () => Promise<void>) {
    this.isRepeating = true;
    try {
      return run();
    } finally {
      this.isRepeating = false;
    }
  }

  private async repeat(changes: Change[], isBack: boolean): Promise<LocalEntity | undefined> {
    let about: LocalEntity | undefined;
    const all: Promise<void>[] = [];
    for (const change of changes) {
      const { type, entityId } = change;
      const known = this.get(entityId);
      const gone = this.trash.find(({ id }) => id === entityId);
      about = known ?? gone ?? about;
      if (change.op === "update") {
        const { before, after } = change;
        const [from, to] = isBack ? [after, before] : [before, after];
        const values = known && valuesToSet(known.data, from, to);
        if (!values) continue;
        const data = values as UpdateData<EntityType>;
        all.push(this.silently(() => this.update(type, entityId, data)));
      } else if ((change.op === "create") === isBack) {
        if (known) all.push(this.silently(() => this.delete(type, entityId)));
      } else if (gone?.version) {
        // Without a version, the server has never seen it, and has nothing to restore.
        all.push(this.silently(() => this.restore(type, entityId, gone.version)));
      }
    }
    await Promise.all(all);
    return about;
  }

  /** Opens the text of an entity for reading and writing. Close it when done. */
  async openBody(type: TypeWithDoc, entityId: string): Promise<Body> {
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

  /**
   * Shows others what this person is looking at or editing. Call it again while they are typing:
   * without that, "editing" turns into "viewing" after a while, so that a field somebody has left open
   * does not look busy for ever.
   */
  setFocus(focus: Focus | null) {
    clearTimeout(this.idleTimer);
    if (focus?.activity === "editing") {
      this.idleTimer = setTimeout(() => this.setFocus({ ...focus, activity: "viewing" }), IDLE_MS);
    }
    if (JSON.stringify(focus) === JSON.stringify(this.focus)) return;
    this.focus = focus;
    this.settle();
  }

  /** Whether this person has the page of a record open, and has not only picked it in a list. */
  setOpened(hasOpened: boolean) {
    if (hasOpened === this.hasOpened) return;
    this.hasOpened = hasOpened;
    this.settle();
  }

  /** The part of the app this person has open, by its name in the address. */
  setPlace(place: string | null) {
    if (place === this.place) return;
    this.place = place;
    this.settle();
  }

  /** Whoever looks at another tab or program is nowhere, until they are back where they were. */
  setAway(isAway: boolean) {
    if (isAway === this.isAway) return;
    this.isAway = isAway;
    this.settle();
  }

  private settle() {
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.sendFocus(), SETTLE_MS);
  }

  /** How much is only on this device and would be lost with `removeCopy`. */
  async unsent(): Promise<{ changes: number; files: number }> {
    const files = await this.store.listFiles();
    return {
      changes: this.queue.length + this.rejectedMutations.length,
      files: files.filter(({ uploaded }) => !uploaded).length,
    };
  }

  /** Removes the copy of the workspace from this device, also what was never sent. */
  async removeCopy() {
    if (this.closed) return;
    this.stop();
    await this.store.erase();
    this.tabs.postMessage(ERASED);
    this.tabs.close();
    this.setStatus("erased");
  }

  close() {
    this.stop();
    this.tabs.close();
    this.store.close();
  }

  private stop() {
    this.closed = true;
    clearTimeout(this.syncTimer);
    clearTimeout(this.idleTimer);
    clearTimeout(this.settleTimer);
    clearTimeout(this.socketTimer);
    this.socket?.close();
  }

  private async searchHere(text: string, type?: EntityType): Promise<SearchHit[]> {
    const entities = [...this.view.values()].filter((entity) => !this.isInTrash(entity));
    const bodies = await this.store.readBodies();
    const texts = new Map([...bodies].map(([id, updates]) => [id, toPlainText(updates)]));
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return searchLocally(entities, texts, text, type).map((hit) =>
      hit.type === "transcript" ? { ...hit, at: placeOf(bodies.get(hit.id) ?? [], words) } : hit,
    );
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
    this.topics.touch("status");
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
    this.isLoaded = snapshot.loaded;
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
    if (JSON.stringify(page.actors) !== JSON.stringify(this.actorList)) {
      this.actorList = page.actors;
      this.topics.touchAll();
    }
    this.topics.touch("status");
    this.isLoaded = !page.more || (this.isLoaded && !page.reset);
    if (page.reset) {
      this.base.clear();
      this.resetCount++;
    }
    for (const entity of page.entities) this.base.set(entity.id, entity);
    for (const id of page.erased) this.base.delete(id);
    if (page.reset) this.projectAll();
    else {
      for (const { id } of page.entities) this.project(id);
      for (const id of page.erased) this.project(id);
    }
    for (const [body, entityId] of this.bodies) {
      body.receive(
        page.edits.filter((edit) => edit.entityId === entityId).map(({ update }) => update),
      );
    }
    this.notify();
    if (page.erased.length || page.entities.some(({ type }) => type === "file")) {
      this.mayHaveCopies = true;
    }
    // Only once everything is here: other files may have the same content.
    if (this.mayHaveCopies && !page.more) void this.forgetFiles();
  }

  /**
   * Removes copies the server does not need any more. It has to know the file as well, not only its content: content
   * without a file is removed there after a while, and then this copy would be the last one.
   */
  private async forgetFiles() {
    const [open, arrived] = [new Set<string>(), new Set<string>()];
    for (const { data } of this.view.values()) if ("hash" in data) open.add(data.hash);
    for (const { data, content } of this.base.values()) {
      if ("hash" in data && content && content.state !== "missing") arrived.add(data.hash);
    }
    this.mayHaveCopies = false;
    await this.store
      .forgetFiles((hash) => open.has(hash) && !arrived.has(hash))
      // The next sync tries again.
      .catch(() => {
        this.mayHaveCopies = true;
      });
  }

  /** Takes over what `Store.settle` has just stored. */
  private showSettled(batch: QueuedMutation[], rejected: RejectedMutation[]) {
    this.revision++;
    const settled = new Set(batch.map(({ mutation }) => mutation.id));
    this.queue = this.queue.filter(({ mutation }) => !settled.has(mutation.id));
    this.rejectedMutations = [...this.rejectedMutations, ...rejected];
    this.topics.touch("status");
    for (const id of new Set(batch.map(({ mutation }) => mutation.entityId))) this.project(id);
    this.notify();
    // The server did not know yet what others may see of the place somebody is at.
    const isKnownNow = batch.some(
      ({ mutation }) => mutation.op === "create" && mutation.entityId === this.focus?.entityId,
    );
    if (isKnownNow) this.sendFocus();
  }

  private projectAll() {
    this.view = new Map();
    this.unconfirmed.clear();
    this.lists.clear();
    this.topics.touchAll();
    for (const [id, entity] of this.base) this.view.set(id, { ...entity, pending: false });
    for (const id of new Set(this.queue.map(({ mutation }) => mutation.entityId))) this.project(id);
  }

  /** Recomputes one entity from the server's state and the queued changes. */
  private project(id: string) {
    const base = this.base.get(id);
    const before = this.view.get(id);
    let entity = base;
    let pending = false;
    for (const { mutation } of this.queue) {
      if (mutation.entityId !== id) continue;
      entity = applyLocally(entity, mutation, this.options.actorId);
      pending = true;
    }
    if (entity) this.view.set(id, { ...entity, pending });
    else this.view.delete(id);

    // Erased here means gone, and what belongs to it with it.
    const isDeleted = entity?.deleted ?? pending;
    const change = (base?.deleted ?? false) !== isDeleted;
    const known = this.unconfirmed.get(id);
    if (change) this.unconfirmed.set(id, isDeleted ? "delete" : "restore");
    else this.unconfirmed.delete(id);
    if (known !== this.unconfirmed.get(id) || (before && before.deleted !== entity?.deleted)) {
      // Others may come and go with it. That is rare, so it need not be precise.
      this.lists.clear();
      this.topics.touchAll();
      return;
    }
    const type = entity?.type ?? before?.type;
    this.topics.touch(id);
    if (!type) return;
    this.lists.delete(type);
    this.topics.touch(type);
    if (entity?.deleted) {
      this.lists.delete("trash");
      this.topics.touch("trash");
    }
  }

  /** Tells the listeners of everything that was touched since the last time. */
  private notify() {
    this.topics.flush();
  }

  /** Tells other tabs to reload. */
  private announce() {
    if (!this.closed) this.tabs.postMessage(null);
  }

  private setStatus(status: SyncStatus) {
    // Final: two tabs may remove the copy at once, and the slower one then fails to.
    if (this.currentStatus === status || this.currentStatus === "erased") return;
    this.currentStatus = status;
    this.topics.touch("status");
    this.notify();
  }

  private setAnswered() {
    if (this.hasAnswer) return;
    this.hasAnswer = true;
    this.topics.touch("status");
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
      if (error instanceof AccessEndedError) {
        // If it fails, opening the app again tries once more.
        await this.removeCopy().catch(() => this.setStatus("signed-out"));
        return;
      }
      // Whoever is signed out stays so without a connection, until the server says otherwise.
      if (error instanceof SignedOutError) this.setStatus("signed-out");
      else if (this.currentStatus !== "signed-out") this.setStatus("offline");
      this.setAnswered();
      delay = backoff(this.syncFailures++);
      if (this.loading) {
        // The status may be the same as before, but now it is known that the server cannot be reached.
        this.topics.touch("status");
        this.notify();
      }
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
        // The answer about the file may have come first, or it was erased meanwhile.
        this.mayHaveCopies = true;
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
      if (this.mayHaveCopies && this.isLoaded && !this.closed) await this.forgetFiles();
    }
    // Something was added meanwhile.
    if (this.uploadAgain) await this.uploadFiles();
  }

  /** Also what the server has removed since, because it did not know the file yet. */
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
    this.topics.touch("status");
    this.notify();
  }

  private async pull() {
    for (let more = true; more; ) {
      const from = await this.store.progress();
      const query = new URLSearchParams({ cursor: String(from?.cursor ?? 0) });
      if (from) query.set("epoch", from.epoch);
      const answer = await this.request<PullResponse>(`sync/pull?${query}`);
      // From the beginning means instead of what is here, not on top of it.
      const page = { ...answer, reset: answer.reset || !from };
      const stored = await this.store.applyPull(from, page);
      more = page.more || !stored;
      const news =
        !this.isLoaded ||
        page.reset ||
        page.entities.length ||
        page.erased.length ||
        JSON.stringify(page.actors) !== JSON.stringify(this.actorList);
      if (!stored || !news) continue;
      this.showPage(page);
      this.announce();
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const send = this.options.fetch ?? fetch;
    const response = await send(`${this.options.url}/api/${path}`, init);
    if (response.status === 401) {
      const reason = refusalSchema.safeParse(await response.json().catch(() => undefined));
      throw reason.success ? new AccessEndedError() : new SignedOutError();
    }
    if (!response.ok) throw new Error(`${path} failed with ${response.status}`);
    this.setAnswered();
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
      this.ownSessionId = undefined;
      this.showPresence(this.live.replace([], undefined));
      if (event.code === UNAUTHORIZED) {
        this.setStatus("signed-out");
        // The answer to a request says why.
        this.requestSync();
      }
      this.socketTimer = setTimeout(() => this.connect(), backoff(this.socketFailures++));
    };
  }

  private receive(message: LiveMessage) {
    if (message.event === "presence") {
      return this.showPresence(this.live.replace(message.data, this.ownSessionId));
    }
    // The own movements come back as well, and are nothing new.
    if (message.event === "moved" && message.data.sessionId === this.ownSessionId) return;
    if (message.event === "moved") return this.showPresence(this.live.move(message.data));
    if (message.event === "left") return this.showPresence(this.live.leave(message.data.sessionId));
    if (message.event === "welcome") {
      this.socketFailures = 0;
      this.ownSessionId = message.data.sessionId;
      this.sendFocus();
    }
    // Something may have changed while the connection was down, so "welcome" syncs as well.
    this.requestSync();
  }

  private showPresence(entityIds: Iterable<string>) {
    for (const id of entityIds) this.topics.touch(`presence:${id}`);
    this.topics.touch("presence");
    this.notify();
  }

  private sendFocus() {
    if (this.ownSessionId && this.socket?.readyState === WebSocket.OPEN) {
      const [focus, place] = this.isAway ? [null, null] : [this.focus, this.place];
      const data = focus && this.hasOpened ? { ...focus, isOpen: true } : focus;
      this.socket.send(JSON.stringify({ event: "focus", data }));
      this.socket.send(JSON.stringify({ event: "place", data: place }));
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

/**
 * When something was finished is noted here and now: it may take days until the server hears about it.
 * Nothing if that has not changed.
 */
function closingOf(type: EntityType, data: EntityData) {
  const closed = withClosing(type, data, new Date().toISOString());
  return closed !== data && "closedAt" in closed && closed.closedAt !== null
    ? { closedAt: closed.closedAt }
    : {};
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
    const given = { ...entityDefinitions[mutation.type].defaults, ...mutation.data } as EntityData;
    const data = withClosing(mutation.type, given, now);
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
    case "update": {
      return { ...entity, data: combine(entity.type, entity.data, mutation.data, now) };
    }
    case "delete":
      if (entity.deleted) return entity;
      return { ...entity, deleted: true, updatedAt: now, updatedBy: actorId };
    case "erase":
      return undefined;
    case "restore":
    case "edit": {
      const { deletedWith: _, ...rest } = entity;
      return { ...rest, deleted: false };
    }
  }
}

/** Too small to be worth restoring alone. */
const isListed = (type: EntityType) =>
  type === "category" || (isSearchable(type) && type !== "line_item" && type !== "transcript");

/** Exponential, with jitter so that clients do not all return at the same moment. */
function backoff(failures: number) {
  const limit = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** failures);
  return limit * (0.5 + Math.random() / 2);
}
