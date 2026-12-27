import {
  type Actor,
  dataShape,
  type Entity,
  type EntityData,
  entityDefinitions,
  type Mutation,
  type MutationResult,
  type PullResponse,
} from "@unite/contracts";
import { type DBSchema, deleteDB, type IDBPDatabase, openDB } from "idb";
import * as Y from "yjs";
import { fromBase64, toBase64 } from "./base64.js";

export interface QueuedMutation {
  /** Position in the queue, assigned by IndexedDB. */
  position: number;
  mutation: Mutation;
}

export interface RejectedMutation {
  mutation: Mutation;
  reason: string;
}

/** Text written without a break is queued as one change, up to this size. */
const MAX_EDIT_LENGTH = 100_000;

/** How far this device has followed the server's change feed. */
interface Progress {
  epoch: string;
  cursor: number;
}

/** The content of a file. */
export interface LocalFile {
  /** `content:` or `preview:` with the hash of the file. */
  key: string;
  blob: Blob;
  size: number;
  /** False as long as this device has the only copy. */
  uploaded: boolean;
  usedAt: number;
}

interface Schema extends DBSchema {
  /** Entities as the server last sent them, without local changes. */
  entities: { key: string; value: Entity };
  /** The text of entities that have one, as merged Yjs updates, by entity id. */
  bodies: { key: string; value: Uint8Array };
  /** Local changes the server has not confirmed, in the order they were made. */
  queue: { key: number; value: Mutation };
  /** Changes the server refused. Kept until the user has seen them. */
  rejected: { key: string; value: RejectedMutation };
  files: { key: string; value: LocalFile };
  state: {
    key: "state";
    /** `shape` is what the app knew about entities when it stored them. */
    value: {
      progress: Progress | null;
      actors: Actor[];
      shape?: string;
      /** Set while loading everything from the beginning has not come to its end. */
      partial?: boolean;
    };
  };
}

export interface Snapshot {
  entities: Entity[];
  queue: QueuedMutation[];
  rejected: RejectedMutation[];
  actors: Actor[];
  /** False until this device has received the whole workspace once. */
  loaded: boolean;
}

/** Often enough to know what was not used for long. */
const USE_NOTED_EVERY_MS = 24 * 60 * 60 * 1_000;

const durable = { durability: "strict" } as const;

/** Everything this device knows, in IndexedDB. Each method is one transaction. */
export class Store {
  private constructor(private readonly db: IDBPDatabase<Schema>) {}

  static async open(name: string) {
    const db = await openDB<Schema>(name, 4, {
      upgrade(database, from, _to, tx) {
        if (from < 3) database.createObjectStore("files", { keyPath: "key" });
        if (from < 2) database.createObjectStore("bodies");
        if (from < 1) {
          database.createObjectStore("entities", { keyPath: "id" });
          database.createObjectStore("queue", { autoIncrement: true });
          database.createObjectStore("rejected", { keyPath: "mutation.id" });
          database.createObjectStore("state");
          return;
        }
        // Older versions knew less about entities, so start over to get it all. The queue stays.
        void tx.objectStore("entities").clear();
        void tx.objectStore("state").clear();
      },
      // Another tab runs a newer version of the app and needs to upgrade the database.
      blocking: (_current, _next, event) => (event.target as IDBDatabase).close(),
    });
    const state = await db.get("state", "state");
    if (state?.progress && state.shape !== dataShape) {
      // This version knows more about entities. They are loaded anew, but until then, which may be a
      // while without a connection, there are those from before.
      await db.put("state", { ...state, progress: null }, "state");
    }
    return new Store(db);
  }

  async read(): Promise<Snapshot> {
    const tx = this.db.transaction(["entities", "queue", "rejected", "state"]);
    const [entities, mutations, positions, rejected, state] = await Promise.all([
      tx.objectStore("entities").getAll(),
      tx.objectStore("queue").getAll(),
      tx.objectStore("queue").getAllKeys(),
      tx.objectStore("rejected").getAll(),
      tx.objectStore("state").get("state"),
    ]);
    const queue = mutations.map((mutation, index) => ({
      position: positions[index] as number,
      mutation,
    }));
    if (state?.shape !== dataShape) {
      for (const entity of entities) {
        const { defaults } = entityDefinitions[entity.type] ?? { defaults: {} };
        entity.data = { ...defaults, ...entity.data } as EntityData;
      }
    }
    const loaded = state !== undefined && !state.partial;
    return { entities, queue, rejected, actors: state?.actors ?? [], loaded };
  }

  async progress(): Promise<Progress | null> {
    return (await this.db.get("state", "state"))?.progress ?? null;
  }

  /** Resolves once the change is on disk. Returns what is queued now, see `joinEdits`. */
  async enqueue(mutation: Mutation): Promise<QueuedMutation> {
    const tx = this.db.transaction("queue", "readwrite", durable);
    const last = mutation.op === "edit" ? await tx.store.openCursor(null, "prev") : null;
    const joined = last && joinEdits(last.value, mutation);
    if (joined) await last.update(joined);
    const position = joined ? last.key : await tx.store.add(mutation);
    await tx.done;
    return { position, mutation: joined ?? mutation };
  }

  /** The text of an entity: what the server sent and what is still queued. */
  async readBody(entityId: string): Promise<string[]> {
    const tx = this.db.transaction(["bodies", "queue"]);
    const [body, mutations] = await Promise.all([
      tx.objectStore("bodies").get(entityId),
      tx.objectStore("queue").getAll(),
    ]);
    return [...(body ? [toBase64(body)] : []), ...editsOf(entityId, mutations)];
  }

  /** All texts at once, for searching in them. Most records have none, and are not in it. */
  async readBodies(): Promise<Map<string, string[]>> {
    const tx = this.db.transaction(["bodies", "queue"]);
    const [ids, bodies, mutations] = await Promise.all([
      tx.objectStore("bodies").getAllKeys(),
      tx.objectStore("bodies").getAll(),
      tx.objectStore("queue").getAll(),
    ]);
    const texts = new Map(ids.map((id, index) => [id, [toBase64(bodies[index] as Uint8Array)]]));
    for (const mutation of mutations) {
      if (mutation.op !== "edit") continue;
      const known = texts.get(mutation.entityId) ?? [];
      texts.set(mutation.entityId, [...known, mutation.update]);
    }
    return texts;
  }

  async nextBatch(size: number): Promise<QueuedMutation[]> {
    const tx = this.db.transaction("queue");
    const [mutations, positions] = await Promise.all([
      tx.store.getAll(null, size),
      tx.store.getAllKeys(null, size),
    ]);
    return mutations.map((mutation, index) => ({
      position: positions[index] as number,
      mutation,
    }));
  }

  /**
   * Stores a page of changes and moves the cursor with it. Returns false and stores nothing if
   * another tab moved the cursor in the meantime: writing would then replace newer entities.
   */
  async applyPull(from: Progress | null, page: PullResponse): Promise<boolean> {
    const tx = this.db.transaction(["entities", "bodies", "state"], "readwrite", durable);
    const state = (await tx.objectStore("state").get("state")) ?? { progress: null, actors: [] };
    if (state.progress?.cursor !== from?.cursor || state.progress?.epoch !== from?.epoch) {
      await tx.done;
      return false;
    }
    if (page.reset) {
      await tx.objectStore("entities").clear();
      await tx.objectStore("bodies").clear();
    }
    const bodies = tx.objectStore("bodies");
    for (const entityId of new Set(page.edits.map((edit) => edit.entityId))) {
      const body = new Y.Doc();
      const known = await bodies.get(entityId);
      if (known) Y.applyUpdate(body, known);
      for (const edit of page.edits) {
        if (edit.entityId === entityId) Y.applyUpdate(body, fromBase64(edit.update));
      }
      void bodies.put(Y.encodeStateAsUpdate(body), entityId);
    }
    for (const entity of page.entities) void tx.objectStore("entities").put(entity);
    for (const id of page.erased) {
      void tx.objectStore("entities").delete(id);
      void bodies.delete(id);
    }
    const progress = { epoch: page.epoch, cursor: page.cursor };
    // Catching up on much at once is no reason to hide what is already here.
    const partial = page.more && (page.reset || state.partial === true);
    void tx
      .objectStore("state")
      .put({ progress, actors: page.actors, shape: dataShape, partial }, "state");
    await tx.done;
    return true;
  }

  /**
   * Removes handled mutations from the queue and returns those the server refused. Call only after
   * pulling their effects.
   */
  async settle(batch: QueuedMutation[], results: MutationResult[]): Promise<RejectedMutation[]> {
    const rejected: RejectedMutation[] = [];
    const resultById = new Map(results.map((result) => [result.id, result]));
    const tx = this.db.transaction(["queue", "rejected"], "readwrite", durable);
    for (const { position, mutation } of batch) {
      const result = resultById.get(mutation.id);
      // Another tab may have added to this entry since it was sent. Then it has a new id.
      const queued = await tx.objectStore("queue").get(position);
      if (!result || queued?.id !== mutation.id) continue;
      void tx.objectStore("queue").delete(position);
      if (result.status === "rejected") {
        const rejection = { mutation, reason: result.reason };
        void tx.objectStore("rejected").put(rejection);
        rejected.push(rejection);
      }
    }
    await tx.done;
    return rejected;
  }

  async dismissRejected(mutationId: string) {
    await this.db.delete("rejected", mutationId);
  }

  async putFile(file: LocalFile) {
    await this.db.put("files", file);
  }

  /**
   * Notes the use, so that `trimFiles` keeps what somebody works with.
   *
   * What comes out of the database must never be put back or shown as it is: in Safari it is only a pointer to a
   * file, which breaks when it is saved again (https://bugs.webkit.org/show_bug.cgi?id=235687). A copy has no such
   * tie. A broken one is removed, so that it is loaded anew.
   */
  async readFile(key: string): Promise<LocalFile | undefined> {
    const file = await this.db.get("files", key);
    if (!file) return undefined;
    const blob = await copyOf(file.blob);
    if (!blob) {
      if (file.uploaded) await this.db.delete("files", key);
      return undefined;
    }
    const usedAt = Date.now();
    if (usedAt - file.usedAt > USE_NOTED_EVERY_MS) await this.replaceFile(key, blob, { usedAt });
    return { ...file, blob };
  }

  /** Only if it is still there: it may have been removed since it was read. */
  private async replaceFile(key: string, blob: Blob, change: Partial<LocalFile>) {
    const tx = this.db.transaction("files", "readwrite");
    const current = await tx.store.get(key);
    if (current) void tx.store.put({ ...current, ...change, blob });
    await tx.done;
  }

  async listFiles(): Promise<LocalFile[]> {
    return this.db.getAll("files");
  }

  async markUploaded(key: string) {
    const file = await this.db.get("files", key);
    const blob = file && (await copyOf(file.blob));
    if (blob) await this.replaceFile(key, blob, { uploaded: true });
    // The server has it by now, and this copy is broken.
    else if (file) await this.db.delete("files", key);
  }

  /** Removes copies of files that are gone. What was not uploaded yet always stays. */
  async forgetFiles(isKept: (hash: string) => boolean) {
    const tx = this.db.transaction("files", "readwrite");
    for (const { key, uploaded } of await tx.store.getAll()) {
      if (uploaded && !isKept(key.slice(key.indexOf(":") + 1))) void tx.store.delete(key);
    }
    await tx.done;
  }

  /** Removes what was not used for longest, but never the only copy. */
  async trimFiles(limit: number) {
    const tx = this.db.transaction("files", "readwrite");
    const files = await tx.store.getAll();
    let total = files.reduce((sum, { size }) => sum + size, 0);
    for (const file of files.sort((a, b) => a.usedAt - b.usedAt)) {
      if (total <= limit) break;
      if (!file.uploaded) continue;
      void tx.store.delete(file.key);
      total -= file.size;
    }
    await tx.done;
  }

  /** Removes everything, also what was never sent. */
  async erase() {
    const stores = [...this.db.objectStoreNames];
    const tx = this.db.transaction(stores, "readwrite", durable);
    for (const name of stores) void tx.objectStore(name).clear();
    await tx.done;
    this.db.close();
    // Another tab may still hold on to the database. It is empty by now, so there is no need to wait.
    await new Promise<void>((resolve, reject) => {
      deleteDB(this.db.name, { blocked: () => resolve() }).then(resolve, reject);
    });
  }

  close() {
    this.db.close();
  }
}

/** Undefined if it cannot be read any more. */
const copyOf = (blob: Blob): Promise<Blob | undefined> =>
  blob.arrayBuffer().then(
    (content) => new Blob([content], { type: blob.type }),
    () => undefined,
  );

/**
 * Writing for hours without a connection should not leave thousands of changes behind. The result has
 * an id of its own: the server may already have received the first part, and must not mistake it for
 * the whole.
 */
function joinEdits(last: Mutation, next: Mutation): Mutation | undefined {
  if (last.op !== "edit" || next.op !== "edit" || last.entityId !== next.entityId) return undefined;
  if (last.update.length + next.update.length > MAX_EDIT_LENGTH) return undefined;
  const update = toBase64(Y.mergeUpdates([fromBase64(last.update), fromBase64(next.update)]));
  return { ...next, update };
}

const editsOf = (entityId: string, mutations: Mutation[]): string[] =>
  mutations.flatMap((mutation) =>
    mutation.op === "edit" && mutation.entityId === entityId ? [mutation.update] : [],
  );
