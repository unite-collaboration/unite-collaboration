import type { SyncClient } from "@unite/sync";
import { type ReactNode, use } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider } from "@/hooks/use-sync";
import { workspace } from "./client";
import type { Landmarks } from "./workspace";

export const useLandmarks = (): Landmarks => use(workspace).landmarks;

/** What the components of the app need around them. */
export function Stage({ client, children }: { client?: SyncClient; children: ReactNode }) {
  const own = use(workspace).client;
  return (
    <TooltipProvider>
      <SyncProvider client={client ?? own}>{children}</SyncProvider>
    </TooltipProvider>
  );
}
