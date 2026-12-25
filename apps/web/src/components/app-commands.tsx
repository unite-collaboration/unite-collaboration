import { useCommands } from "@/hooks/use-commands";
import { CreateDialog } from "./create-record";

/** Inside of the page, because a menu can fold the sidebar away. */
export function AppCommands({ onSearch }: { onSearch: () => void }) {
  const { creating, stop } = useCommands(onSearch);
  if (!creating) return null;
  return (
    <CreateDialog key={creating} type={creating} open onOpenChange={(open) => !open && stop()} />
  );
}
