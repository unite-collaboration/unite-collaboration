import { billingOf, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { useList } from "./use-sync";

export interface Unplanned {
  entity: LocalEntity;
  /** With VAT. */
  amount: number;
}

/** What was agreed on, but nobody has planned or charged: it would be missing in every sum. */
export function useUnplanned(): Unplanned[] {
  const proposals = useList("proposal");
  const opportunities = useList("opportunity");
  const income = useList("income");
  const invoice = useList("invoice");
  const line_item = useList("line_item");
  return useMemo(() => {
    const accepted = proposals.filter(({ data }) => data.status === "accepted");
    const ofProposals = accepted.flatMap((entity): Unplanned[] => {
      const items = line_item.filter(({ data }) => data.proposalId === entity.id);
      const { gross } = totalOf(
        items.map(({ data }) => data),
        entity.data.discount,
      );
      const { unplanned } = billingOf(entity.id, gross, { income, invoice, line_item });
      return unplanned > 0 ? [{ entity: entity as LocalEntity, amount: unplanned }] : [];
    });
    const offered = new Set(proposals.map(({ data }) => data.opportunityId));
    const ofOpportunities = opportunities.flatMap((entity): Unplanned[] => {
      const { stage, amount, companyId } = entity.data;
      if (stage !== "won" || !amount || offered.has(entity.id)) return [];
      // Without a proposal, only the company says what belongs together.
      const isKnown = [...income, ...invoice].some(
        ({ data }) => companyId && data.companyId === companyId,
      );
      return isKnown ? [] : [{ entity: entity as LocalEntity, amount }];
    });
    return [...ofProposals, ...ofOpportunities];
  }, [proposals, opportunities, income, invoice, line_item]);
}
