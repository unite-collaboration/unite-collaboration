import {
  type AutomationOccasion,
  canStartItself,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  missingFor,
  type Requirement,
  type UpdateData,
} from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { createContext, use, useCallback } from "react";
import { followingFrom } from "@/lib/finances";
import { outcomesOf } from "@/lib/statements";
import { useClient } from "./use-sync";

type Target = Pick<LocalEntity, "id" | "type">;

/** Resolves to false if somebody was asked for what is missing, and changed their mind. */
export type Change = (target: Target, data: Record<string, unknown>) => Promise<boolean>;

/** What has to be said together with a change: a field, or for an idea, what it leads to. */
export type Missing = Requirement["field"] | "outcome";

export function whatIsMissing(
  client: SyncClient,
  { id, type }: Target,
  data: Record<string, unknown>,
): Missing | undefined {
  const before = client.get(id)?.data;
  if (!before) return undefined;
  const after = { ...before, ...data } as EntityData;
  if (type === "idea") {
    const [now, then] = [after, before] as EntityDataByType["idea"][];
    const isNew = now?.status === "accepted" && then?.status !== "accepted";
    return isNew && !outcomesOf(client, id).length ? "outcome" : undefined;
  }
  return missingFor(type, after, before)?.field;
}

/** Set by `Questions`, which can ask people. */
export const ChangeContext = createContext<Change | undefined>(undefined);

/**
 * For every change of a status, a stage or a person, wherever it is made: on a board, in a table, from a
 * menu. Whoever takes a task out of the inbox is asked who does it, so that the server never has to refuse.
 */
export function useChange(): Change {
  const client = useClient();
  const plain = useCallback<Change>(
    async ({ id, type }, given) => {
      const data = followingFrom(client, { id, type }, given);
      // Whoever says when it is due wants it to happen then.
      if (type === "automation" && given.occasion)
        data.startsItself ??= canStartItself(given.occasion as AutomationOccasion);
      await client.update(type, id, data as UpdateData<EntityType>);
      return true;
    },
    [client],
  );
  return use(ChangeContext) ?? plain;
}
