import type { LocalEntity } from "@unite/sync";
import { useMoney } from "@/hooks/use-settings";
import { useDescribeWorth, useWorth } from "@/hooks/use-worth";

/** What a proposal is worth, with tax. */
export function ProposalTotal({ proposal }: { proposal: LocalEntity }) {
  const money = useMoney();
  return useDescribeWorth()(useWorth("proposal")(proposal)) || money(0);
}
