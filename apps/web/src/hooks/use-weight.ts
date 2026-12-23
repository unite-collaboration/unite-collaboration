import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { companiesBehind } from "@/lib/statements";
import { useClient, useList } from "./use-sync";

/** Draws something anew whenever anything changes that says which company wants which idea. */
export function useStatementsChange() {
  return [useList("reference"), useList("feedback"), useList("contact")] as const;
}

/** What weighs more comes first in a list: for ideas, that is how many companies want them. */
export function useWeight(type: EntityType): ((entity: LocalEntity) => number) | undefined {
  const client = useClient();
  useStatementsChange();
  return type === "idea" ? ({ id }) => companiesBehind(client, id).length : undefined;
}
