import { billingOf, isBilled, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { useList } from "./use-sync";
import type { Worth } from "./use-worth";

export interface Unplanned {
  entity: LocalEntity;
  /** Without VAT. */
  worth: Worth;
}

/** What was agreed on, but nobody has planned or charged. It counts as fixed, but nobody has said when it will be paid. */
export function useUnplanned(): Unplanned[] {
  const proposals = useList("proposal");
  const opportunities = useList("opportunity");
  const income = useList("income");
  const invoice = useList("invoice");
  const line_item = useList("line_item");
  const reference = useList("reference");
  return useMemo(() => {
    const accepted = proposals.filter(({ data }) => data.status === "accepted");
    const ofProposals = accepted.flatMap((entity): Unplanned[] => {
      const items = line_item.filter(({ data }) => data.proposalId === entity.id);
      const { net, gross, recurring } = totalOf(
        items.map(({ data }) => data),
        entity.data.discount,
      );
      const { unplanned } = billingOf(entity.id, gross, { income, invoice, line_item });
      const isPlanned = income.some(({ data }) => data.proposalId === entity.id && data.rhythm);
      const again = isPlanned ? [] : recurring;
      const worth: Worth = {
        // The same part of it is tax as of all of it.
        once: gross ? Math.round((Math.max(0, unplanned) * net) / gross) : 0,
        ...Object.fromEntries(again.map(({ rhythm, net }) => [rhythm, net])),
      };
      return Object.values(worth).some(Boolean) ? [{ entity: entity as LocalEntity, worth }] : [];
    });
    const offered = new Set(accepted.map(({ data }) => data.opportunityId));
    const ofOpportunities = opportunities.flatMap((entity): Unplanned[] => {
      const { stage, amount } = entity.data;
      if (stage !== "won" || !amount || offered.has(entity.id)) return [];
      const isKnown = isBilled(entity, { income, invoice, proposal: proposals, reference });
      return isKnown ? [] : [{ entity: entity as LocalEntity, worth: { once: amount } }];
    });
    return [...ofProposals, ...ofOpportunities];
  }, [proposals, opportunities, income, invoice, line_item, reference]);
}
