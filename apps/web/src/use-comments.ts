import type { EntityDataByType } from "@unite/contracts";
import { useSync } from "./use-sync";

/** The place in a document a comment is about. */
export type Place = Pick<EntityDataByType["comment"], "blockId" | "quote">;

/** The comments on a record, oldest first, and a way to add one. */
export function useComments(targetId: string) {
  const client = useSync();
  return {
    comments: client
      .list("comment")
      .filter(({ data }) => data.targetId === targetId)
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
    add: (text: string, place?: Place) => {
      const body = text.trim();
      if (body) void client.create("comment", { targetId, body, ...place });
    },
  };
}
