import { totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMoney } from "../use-settings";
import { useList } from "../use-sync";

/** What a proposal is worth, with tax. */
export function ProposalTotal({ proposal: { id, data } }: { proposal: LocalEntity<"proposal"> }) {
  const money = useMoney();
  const items = useList("line_item").filter((item) => item.data.proposalId === id);
  return money(
    totalOf(
      items.map((item) => item.data),
      data.discount,
    ).gross,
  );
}
