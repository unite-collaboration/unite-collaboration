import type { Entity, EntityType, Presence } from "@unite/contracts";
import type { LocalEntity, SyncClient, Topic } from "@unite/sync";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useReducer,
  useSyncExternalStore,
} from "react";

const SyncContext = createContext<SyncClient | null>(null);

export function SyncProvider({ client, children }: { client: SyncClient; children: ReactNode }) {
  return <SyncContext value={client}>{children}</SyncContext>;
}

/** For writing. Does not render again by itself. */
export function useClient(): SyncClient {
  const client = use(SyncContext);
  if (!client) throw new Error("useClient needs a SyncProvider");
  return client;
}

/**
 * The local copy of the workspace. Renders again whenever anything in it changes, so in anything that
 * is on screen many times, use one of the hooks below instead.
 */
export function useSync(): SyncClient {
  const client = useClient();
  const [, render] = useReducer((count: number) => count + 1, 0);
  useEffect(() => client.subscribe(render), [client]);
  return client;
}

/** Renders again only when `topic` changes. `read` has to return the same thing as long as it is. */
function useTopic<T>(topic: Topic, read: (client: SyncClient) => T): T {
  const client = useClient();
  const watch = useCallback((render: () => void) => client.watch(topic, render), [client, topic]);
  return useSyncExternalStore(watch, () => read(client));
}

/** One entity, or undefined if it does not exist, is in the trash, or is of another type. */
export function useEntity<T extends EntityType>(
  id: string | null | undefined,
  type?: T,
): LocalEntity<T> | undefined {
  const found = useTopic(id ?? "", (client) => (id ? client.get(id) : undefined));
  return type && found?.type !== type ? undefined : (found as LocalEntity<T> | undefined);
}

export const useList = <T extends EntityType>(type: T): readonly LocalEntity<T>[] =>
  useTopic(type, (client) => client.list(type));

/** Everyone who is at this entity, or at one field of it, from wherever in the app. */
export const usePresence = (entityId: string, field?: string): readonly Presence[] =>
  useTopic(`presence:${entityId}`, (client) => client.presenceAt(entityId, field));

export const useActors = () => useTopic("status", (client) => client.actors);

/** What this person has open. There is only one page at a time. */
let opened: string | null = null;

/** Shows others that this person has the entity open. */
export function useViewing({ id }: Pick<Entity, "id">) {
  const client = useClient();
  useEffect(() => {
    opened = id;
    leaveField(client);
    return () => {
      opened = null;
      leaveField(client);
    };
  }, [client, id]);
}

/** After editing something, also in a table, this person is back at what they have open. */
export const leaveField = (client: SyncClient) =>
  client.setFocus(opened ? { entityId: opened, field: null, activity: "viewing" } : null);
