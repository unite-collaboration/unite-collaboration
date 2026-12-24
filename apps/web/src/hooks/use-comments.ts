import type { EntityDataByType } from "@unite/contracts";
import { useSync } from "./use-sync";

/** The place in a document a comment is about. */
export type Place = Pick<EntityDataByType["comment"], "blockId" | "quote">;

/** A comment that is not written yet: what it will be about, and what it begins with. */
export interface Draft extends Place {
  text?: string;
}

/** For a comment on the whole record. */
export const NOWHERE: Place = { blockId: null, quote: "" };

/** The comments on a record as threads, oldest first, and what can be done with them. */
export function useComments(targetId: string) {
  const client = useSync();
  const comments = client
    .list("comment")
    .filter(({ data }) => data.targetId === targetId)
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  const known = new Set(comments.map(({ id }) => id));
  const threads = comments
    // What answers something that is not here stands on its own, so that it does not disappear.
    .filter(({ data }) => !data.parentId || !known.has(data.parentId))
    .map((first) => ({
      first,
      answers: comments.filter(({ data }) => data.parentId === first.id),
    }));
  return {
    comments,
    threads,
    add: (text: string, more?: Place | { parentId: string }) => {
      const body = text.trim();
      if (body) void client.create("comment", { targetId, body, ...more });
    },
    edit: (id: string, text: string) => {
      const body = text.trim();
      if (body) void client.update("comment", id, { body });
    },
    resolve: (id: string, resolved: boolean) =>
      void client.update("comment", id, {
        resolvedAt: resolved ? new Date().toISOString() : null,
      }),
  };
}
