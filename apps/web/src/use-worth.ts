import { type EntityDataByType, type EntityType, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useList } from "./use-sync";

/** What a record is worth in cents: what is expected of an opportunity, and what a proposal offers. */
export function useWorth(type: EntityType): (entity: LocalEntity) => number {
  const items = useList("line_item");
  return ({ id, data }) => {
    if (type === "opportunity") return (data as EntityDataByType["opportunity"]).amount ?? 0;
    if (type !== "proposal") return 0;
    const offered = items.filter((item) => item.data.proposalId === id).map((item) => item.data);
    return totalOf(offered, (data as EntityDataByType["proposal"]).discount).gross;
  };
}
