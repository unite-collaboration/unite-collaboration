import type { EntityType } from "@unite/contracts";
import { useEffect, useState } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { onCommandInApp } from "@/lib/app";

/** Does what somebody has chosen in a menu of the app. `creating` is what they want to make. */
export function useCommands(onSearch: () => void) {
  const { toggleSidebar } = useSidebar();
  const [creating, setCreating] = useState<EntityType>();
  useEffect(
    () =>
      onCommandInApp((command) => {
        if (command === "search") onSearch();
        else if (command === "sidebar") toggleSidebar();
        else setCreating(command.slice("new:".length) as EntityType);
      }),
    [onSearch, toggleSidebar],
  );
  return { creating, stop: () => setCreating(undefined) };
}
