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

const NOBODY: readonly Presence[] = [];

/**
 * Everyone who is at this entity, or at one field of it, from wherever in the app. Whoever is at a line of a
 * proposal is at the proposal.
 */
export function usePresence(entityId: string, field?: string): readonly Presence[] {
  const topic: Topic = `presence:${entityId}`;
  const present = useTopic(topic, (client) => client.presenceAt(entityId, field));
  const client = useClient();
  const hasLines = field === undefined && client.get(entityId)?.type === "proposal";
  const everyone = useTopic(hasLines ? "presence" : topic, ({ presence }) =>
    hasLines ? presence : NOBODY,
  );
  if (!hasLines) return present;
  const atLines = everyone.flatMap((each): Presence[] => {
    const { focus } = each;
    const line = client.get(focus?.entityId ?? "");
    if (!focus || line?.type !== "line_item") return [];
    if ((line as LocalEntity<"line_item">).data.proposalId !== entityId) return [];
    // The proposal may have a field of the same name, which is not the one they are at.
    return [{ ...each, focus: { entityId, field: null, activity: focus.activity } }];
  });
  return atLines.length ? [...present, ...atLines] : present;
}

export const useActors = () => useTopic("status", (client) => client.actors);

/** Everyone else who is in the workspace, wherever that is. */
export const usePresent = (): readonly Presence[] =>
  useTopic("presence", (client) => client.presence);

/** What this person has open, the latest last: a drawer lies on top of a page that is still there. */
let opened: { id: string }[] = [];

export const hasOpened = () => opened.length > 0;

/** Shows others that this person has the entity open. Nothing without an id. */
export function useViewing({ id }: Pick<Entity, "id">) {
  const client = useClient();
  useEffect(() => {
    if (!id) return;
    const place = { id };
    opened = [...opened, place];
    leaveField(client);
    return () => {
      opened = opened.filter((each) => each !== place);
      leaveField(client);
    };
  }, [client, id]);
}

/** After editing something, also in a table, this person is back at what they have open. */
export function leaveField(client: SyncClient) {
  const id = opened.at(-1)?.id;
  client.setOpened(id !== undefined);
  client.setFocus(id ? { entityId: id, field: null, activity: "viewing" } : null);
}
