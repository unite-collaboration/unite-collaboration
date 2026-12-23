import type { LocalEntity } from "@unite/sync";
import { toast } from "@/components/ui/toast";
import { useClient } from "./use-sync";

/** Deletes something without asking, and offers to take that back. */
export function useRemove() {
  const client = useClient();
  return async ({ type, id }: Pick<LocalEntity, "type" | "id">, title: string) => {
    await client.delete(type, id);
    const note = toast.add({
      title,
      actionProps: {
        children: "Undo",
        onClick: () => {
          const gone = client.trash.find((entity) => entity.id === id);
          if (gone) void client.restore(type, id, gone.version);
          toast.close(note);
        },
      },
    });
  };
}
