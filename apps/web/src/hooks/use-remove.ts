import type { LocalEntity } from "@unite/sync";
import { useClient } from "./use-sync";
import { offerUndo } from "./use-undo";

/** Deletes something without asking, and offers to take that back. */
export function useRemove() {
  const client = useClient();
  return async ({ type, id }: Pick<LocalEntity, "type" | "id">, title: string) => {
    await client.delete(type, id);
    offerUndo(title, () => {
      const gone = client.trash.find((entity) => entity.id === id);
      if (gone) void client.restore(type, id, gone.version);
    });
  };
}
