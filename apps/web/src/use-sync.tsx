import type { SyncClient } from "@unite/sync";
import { createContext, type ReactNode, use, useEffect, useReducer } from "react";

const SyncContext = createContext<SyncClient | null>(null);

export function SyncProvider({ client, children }: { client: SyncClient; children: ReactNode }) {
  return <SyncContext value={client}>{children}</SyncContext>;
}

/** The local copy of the workspace. Renders again whenever anything in it changes. */
export function useSync(): SyncClient {
  const client = use(SyncContext);
  if (!client) throw new Error("useSync needs a SyncProvider");
  const [, render] = useReducer((count: number) => count + 1, 0);
  useEffect(() => client.subscribe(render), [client]);
  return client;
}
