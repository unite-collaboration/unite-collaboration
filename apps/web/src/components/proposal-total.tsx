import type { LocalEntity } from "@unite/sync";
import { useMoney } from "../use-settings";
import { useWorth } from "../use-worth";

/** What a proposal is worth, with tax. */
export function ProposalTotal({ proposal }: { proposal: LocalEntity }) {
  return useMoney()(useWorth("proposal")(proposal));
}
