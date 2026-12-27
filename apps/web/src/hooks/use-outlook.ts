import {
  type Certainty,
  type OutlookEntry,
  type OutlookMonth,
  outlook,
  type Sums,
} from "@unite/contracts";
import { useMemo } from "react";
import { t } from "@/lib/i18n";
import { useList } from "./use-sync";
import { useToday } from "./use-today";

export const spans = [
  { id: "", title: t("This year") },
  { id: "next", title: t("Next 12 months") },
  { id: "last", title: t("Last year") },
];

/** One record, with everything it brings in the time that is shown. */
export interface OutlookPart extends OutlookEntry {
  /** How many times. */
  count: number;
}

export interface Finances {
  months: OutlookMonth[];
  in: Sums;
  out: Sums;
  /** Everything that comes for sure, whether it is there already or not. */
  fixed: number;
  expenses: number;
  /** How much of the potential there would be if all of it came. */
  atMost: number;
  /** In percent of the expenses. */
  covered: number;
  coveredAtMost: number;
  /** Has no day yet, so no month can show it. */
  undated: number;
  chances: OutlookPart[];
  open: OutlookPart[];
  categories: { category: string | null; amount: number }[];
  isEmpty: boolean;
}

export const add = ({ done, fixed, possible }: Sums) => done + fixed + possible;

/** What is sure and what may come, next to what it costs. Without VAT, which is nobody's to keep. */
export function useOutlook(span: string): Finances {
  const today = useToday();
  const income = useList("income");
  const expense = useList("expense");
  const invoice = useList("invoice");
  const line_item = useList("line_item");
  const proposal = useList("proposal");
  const opportunity = useList("opportunity");
  const reference = useList("reference");
  return useMemo(() => {
    const year = Number(today.slice(0, 4)) - (span === "last" ? 1 : 0);
    const from = span === "next" ? `${today.slice(0, 7)}-01` : `${year}-01-01`;
    const data = { income, expense, invoice, line_item, proposal, opportunity, reference };
    const result = outlook(data, from, 12, today);
    const expenses = add(result.out);
    const fixed = result.in.done + result.in.fixed;
    const partOf = (amount: number) => (expenses ? Math.round((amount * 100) / expenses) : 0);
    const coming = result.entries.filter(({ direction }) => direction === "in");
    const chances = combine(coming, "possible").sort((a, b) => b.amount - a.amount);
    const byCategory = new Map<string | null, number>();
    for (const { direction, category, amount } of result.entries) {
      if (direction === "in") continue;
      byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
    }
    return {
      ...result,
      fixed,
      expenses,
      atMost: chances.reduce((sum, { full }) => sum + full, 0),
      covered: partOf(fixed),
      coveredAtMost: partOf(fixed + result.in.possible),
      undated: chances.reduce((sum, { on, amount }) => sum + (on === null ? amount : 0), 0),
      chances,
      open: combine(coming, "fixed"),
      categories: [...byCategory]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      isEmpty: !result.entries.length,
    };
  }, [income, expense, invoice, line_item, proposal, opportunity, reference, span, today]);
}

/** What comes every month is one thing to look at, and not twelve. The entries are in the order of their days. */
function combine(entries: readonly OutlookEntry[], certainty: Certainty): OutlookPart[] {
  const found = new Map<string, OutlookPart>();
  for (const entry of entries) {
    if (entry.certainty !== certainty) continue;
    const known = found.get(entry.id);
    if (!known) found.set(entry.id, { ...entry, count: 1 });
    else {
      known.amount += entry.amount;
      known.full += entry.full;
      known.count += 1;
      known.isOverdue ||= entry.isOverdue;
    }
  }
  return [...found.values()];
}

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

/** What has to be paid every month, whatever happens. What comes once a year counts with its twelfth part. */
export function useMonthlyCosts() {
  const today = useToday();
  return useList("expense")
    .map(({ data }) => data)
    .filter(({ rhythm, endsOn, category }) => {
      return rhythm && category !== "vat" && (!endsOn || endsOn >= today);
    })
    .reduce(
      (sum, { amount, tax, rhythm }) => sum + (rhythm ? (amount - tax) / MONTHS[rhythm] : 0),
      0,
    );
}
