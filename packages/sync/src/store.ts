import type { Actor, Entity, Mutation, MutationResult, PullResponse } from "@unite/contracts";
import { type DBSchema, type IDBPDatabase, openDB } from "idb";

export interface QueuedMutation {
  /** Position in the queue, assigned by IndexedDB. */
  position: number;
  mutation: Mutation;
}

export interface RejectedMutation {
  mutation: Mutation;
  reason: string;
}

/** How far this device has followed the server's change feed. */
interface Progress {
  epoch: string;
  cursor: number;
}

interface Schema extends DBSchema {
  /** Entities as the server last sent them, without local changes. */
  entities: { key: string; value: Entity };
  /** Local changes the server has not confirmed, in the order they were made. */
  queue: { key: number; value: Mutation };
  /** Changes the server refused. Kept until the user has seen them. */
  rejected: { key: string; value: RejectedMutation };
  state: { key: "state"; value: { progress: Progress | null; actors: Actor[] } };
}

export interface Snapshot {
  entities: Entity[];
  queue: QueuedMutation[];
  rejected: RejectedMutation[];
  actors: Actor[];
}

const durable = { durability: "strict" } as const;

/** Everything this device knows, in IndexedDB. Each method is one transaction. */
export class Store {
  private constructor(private readonly db: IDBPDatabase<Schema>) {}

  static async open(name: string) {
    const db = await openDB<Schema>(name, 1, {
      upgrade(database) {
        database.createObjectStore("entities", { keyPath: "id" });
        database.createObjectStore("queue", { autoIncrement: true });
        database.createObjectStore("rejected", { keyPath: "mutation.id" });
        database.createObjectStore("state");
      },
      // Another tab runs a newer version of the app and needs to upgrade the database.
      blocking: (_current, _next, event) => (event.target as IDBDatabase).close(),
    });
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
    return { entities, queue, rejected, actors: state?.actors ?? [] };
  }

  async progress(): Promise<Progress | null> {
    return (await this.db.get("state", "state"))?.progress ?? null;
  }

  /** Resolves once the change is on disk. */
  async enqueue(mutation: Mutation): Promise<number> {
    const tx = this.db.transaction("queue", "readwrite", durable);
    const position = await tx.store.add(mutation);
    await tx.done;
    return position;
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
    const tx = this.db.transaction(["entities", "state"], "readwrite", durable);
    const state = (await tx.objectStore("state").get("state")) ?? { progress: null, actors: [] };
    if (state.progress?.cursor !== from?.cursor || state.progress?.epoch !== from?.epoch) {
      await tx.done;
      return false;
    }
    if (page.reset) await tx.objectStore("entities").clear();
    for (const entity of page.entities) void tx.objectStore("entities").put(entity);
    const progress = { epoch: page.epoch, cursor: page.cursor };
    void tx.objectStore("state").put({ progress, actors: page.actors }, "state");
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
      if (!result) continue;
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

  close() {
    this.db.close();
  }
}
