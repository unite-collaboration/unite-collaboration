import { billingOf } from "@unite/contracts";
import { useList } from "./use-sync";

/** How much of a proposal is paid, planned or charged, and what nobody has thought of yet. */
export function useBilling(proposalId: string, gross: number) {
  const data = {
    income: useList("income"),
    invoice: useList("invoice"),
    line_item: useList("line_item"),
  };
  return billingOf(proposalId, gross, data);
}
