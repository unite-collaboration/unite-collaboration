import { type ReactNode, use } from "react";
import { Questions } from "@/components/questions";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider } from "@/hooks/use-sync";
import { workspace } from "./client";
import type { Landmarks } from "./workspace";

export const useLandmarks = (): Landmarks => use(workspace).landmarks;

/** What the components of the app need around them. */
export function Stage({ children }: { children: ReactNode }) {
  const { client } = use(workspace);
  return (
    <TooltipProvider>
      <SyncProvider client={client}>
        <Questions>{children}</Questions>
      </SyncProvider>
    </TooltipProvider>
  );
}
