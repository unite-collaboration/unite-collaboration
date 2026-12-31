import {
  amountsOfInvoice,
  type EntityDataByType,
  type EntityType,
  paymentRhythms,
  totalOf,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { isInvoice, isMovement } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { useMoney } from "./use-settings";
import { useList } from "./use-sync";

/** In cents. What comes again and again is never added to what comes once. */
export type Worth = Partial<Record<"once" | (typeof paymentRhythms)[number], number>>;

/** What an invoice, an income or an expense comes to, without VAT. */
export function useAmountOf(): (entity: LocalEntity) => number {
  const invoices = useList("invoice");
  const items = useList("line_item");
  return (entity) =>
    isInvoice(entity)
      ? amountsOfInvoice(entity, invoices, items).net
      : isMovement(entity)
        ? entity.data.amount - entity.data.tax
        : 0;
}

/** What a record is worth: what is expected of an opportunity, and what a proposal offers, without VAT. */
export function useWorth(type: EntityType): (entity: LocalEntity) => Worth {
  const items = useList("line_item");
  return ({ id, data }) => {
    if (type === "opportunity") {
      return { once: (data as EntityDataByType["opportunity"]).amount ?? 0 };
    }
    if (type !== "proposal") return {};
    const offered = items.filter((item) => item.data.proposalId === id).map((item) => item.data);
    const { net, recurring } = totalOf(offered, (data as EntityDataByType["proposal"]).discount);
    return {
      once: net,
      ...Object.fromEntries(recurring.map((each) => [each.rhythm, each.net])),
    };
  };
}

export function addWorth(a: Worth, b: Worth): Worth {
  const sum = { ...a };
  for (const [key, amount] of Object.entries(b) as [keyof Worth, number][]) {
    sum[key] = (sum[key] ?? 0) + amount;
  }
  return sum;
}

/** "€1,200 + €900/month", or nothing. */
export function useDescribeWorth() {
  const money = useMoney();
  return (worth: Worth, digits?: number) =>
    (["once", ...paymentRhythms] as const)
      .flatMap((key) => {
        const amount = worth[key];
        if (!amount) return [];
        const text = money(amount, digits);
        return key === "once" ? text : rhythmTexts[key](text);
      })
      .join(" + ");
}

const rhythmTexts = {
  monthly: (amount: string) => t("{amount}/month", { amount }),
  quarterly: (amount: string) => t("{amount}/quarter", { amount }),
  yearly: (amount: string) => t("{amount}/year", { amount }),
};
