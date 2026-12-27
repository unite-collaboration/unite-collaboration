import { TRASH_DAYS } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { isStar } from "./use-favorites";
import { useSync } from "./use-sync";

const DAY_MS = 86_400_000;

/** What was deleted, and what can be done with it. */
export function useTrash() {
  const client = useSync();
  // A star that was taken away is nothing anybody looks for here.
  const trash = client.trash.filter(
    (entity) => entity.type !== "view" || !isStar(entity as LocalEntity<"view">),
  );
  const items = trash.map((entity) => {
    const end = Date.parse(entity.updatedAt) + TRASH_DAYS * DAY_MS;
    return {
      entity,
      deletedBy: client.actors.find(({ id }) => id === entity.updatedBy),
      daysLeft: Math.max(0, Math.ceil((end - Date.now()) / DAY_MS)),
    };
  });
  return {
    items,
    restore: ({ type, id, version }: LocalEntity) => void client.restore(type, id, version),
    erase: (entities: LocalEntity[]) => {
      for (const { type, id } of entities) void client.erase(type, id);
    },
  };
}
