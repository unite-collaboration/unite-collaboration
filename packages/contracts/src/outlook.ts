import type { EntityDataByType, EntityType } from "./entities.js";
import { type Advance, advanceOf, receivedOf, totalOfInvoice } from "./invoicing.js";
import { addDays, addMonths, datesOf, totalOf } from "./money.js";

type Row<T extends EntityType> = { id: string; data: EntityDataByType[T] };

export interface OutlookData {
  income: readonly Row<"income">[];
  expense: readonly Row<"expense">[];
  invoice: readonly Row<"invoice">[];
  line_item: readonly Row<"line_item">[];
  proposal: readonly Row<"proposal">[];
  opportunity: readonly Row<"opportunity">[];
  reference: readonly Row<"reference">[];
  category: readonly Row<"category">[];
}

/**
 * How sure it is. `done`: the money has come or gone. `fixed`: it was agreed on, such as an invoice, a contract or
 * the rent. `possible`: it may become something, and counts as far as it is likely. An expense is only `possible` as long
 * as it is a forecast.
 */
export type Certainty = "done" | "fixed" | "possible";

/** One amount of money in the overview. All amounts are without VAT, in cents. */
export interface OutlookEntry {
  id: string;
  type: "income" | "expense" | "invoice" | "proposal" | "opportunity";
  direction: "in" | "out";
  title: string;
  certainty: Certainty;
  /** As much of it as is likely. */
  amount: number;
  /** All of it. */
  full: number;
  /** In percent. */
  probability: number;
  /** When it came, or is expected. Null if nobody has said when. */
  on: string | null;
  /** Should have been paid by now. It counts in this month, but nobody knows when it comes. */
  isOverdue: boolean;
  /** Comes again and again. */
  isRecurring: boolean;
  /** Nobody has sent a bill for it yet. */
  isForecast: boolean;
  /** Null for what has none, or one that is in the trash. */
  categoryId: string | null;
  companyId: string | null;
}

export type Sums = Record<Certainty, number>;

export interface OutlookMonth {
  /** Its first day. */
  from: string;
  in: Sums;
  out: Sums;
}

export interface Outlook {
  months: OutlookMonth[];
  in: Sums;
  out: Sums;
  /** In the time that was asked for, and what nobody has said a day for. The earliest first. */
  entries: OutlookEntry[];
}

/** How often an opportunity is won from this stage on, as long as nobody has said how likely it is. */
export const usualChance = { lead: 10, qualified: 25, proposal: 50, negotiation: 75 } as const;
/** Of a proposal that belongs to no opportunity. */
const CHANCE_OF_PROPOSAL = 50;

/** Categories of what only passes through, which is neither income nor an expense. */
export const passedOnIn = (categories: readonly Row<"category">[]): ReadonlySet<string | null> =>
  new Set(categories.filter(({ data }) => data.isPassedOn).map(({ id }) => id));

export const chanceOf = ({
  stage,
  probability,
}: Pick<EntityDataByType["opportunity"], "stage" | "probability">): number =>
  probability ?? (stage === "won" ? 100 : stage === "lost" ? 0 : usualChance[stage]);

const noSums = (): Sums => ({ done: 0, fixed: 0, possible: 0 });

/**
 * What came in and went out, what surely will, and what may, month by month: this is the one place where it is decided
 * what counts and how much. Nothing counts twice: a planned income gives way to its invoice, and an opportunity to
 * what was already planned for it.
 */
export function outlook(
  data: OutlookData,
  /** The first day of a month. */
  from: string,
  months: number,
  today: string,
  /** Only what is in one of these categories. Null is what has none. */
  categoryIds?: readonly (string | null)[],
): Outlook {
  const end = addDays(addMonths(from, months), -1);
  const passedOn = passedOnIn(data.category);
  const known = new Set(data.category.map(({ id }) => id));
  const all = [
    ...entriesOfInvoices(data, today),
    ...entriesOfMovements(data, end, today),
    ...entriesOfChances(data, end, today),
  ]
    .filter(({ categoryId }) => !passedOn.has(categoryId))
    .map((entry) => (known.has(entry.categoryId ?? "") ? entry : { ...entry, categoryId: null }))
    .filter(({ categoryId }) => !categoryIds || categoryIds.includes(categoryId));
  const result: OutlookMonth[] = Array.from({ length: months }, (_, index) => ({
    from: addMonths(from, index),
    in: noSums(),
    out: noSums(),
  }));
  const [sumsIn, sumsOut] = [noSums(), noSums()];
  const isPast = end < today;
  const entries = all.filter((entry) => {
    if (!entry.full) return false;
    // Nobody can say in which year it will be, so it counts from now on.
    if (entry.on === null) return !isPast;
    const on = dayThatCounts(entry, today);
    return on >= from && on <= end;
  });
  for (const entry of entries) {
    const sums = entry.direction === "in" ? sumsIn : sumsOut;
    sums[entry.certainty] += entry.amount;
    if (entry.on === null) continue;
    const month = dayThatCounts(entry, today).slice(0, 7);
    const found = result.find((each) => each.from.startsWith(month));
    if (found) found[entry.direction][entry.certainty] += entry.amount;
  }
  entries.sort((a, b) => (a.on ?? "9999").localeCompare(b.on ?? "9999"));
  return { months: result, in: sumsIn, out: sumsOut, entries };
}

export interface CategorySum {
  /** Null for what has none. */
  categoryId: string | null;
  direction: OutlookEntry["direction"];
  sums: Sums;
  /** All of them together. */
  amount: number;
}

/** How much of it is in each category, the most first, and what has none at the end. */
export function byCategory(entries: readonly OutlookEntry[]): CategorySum[] {
  const all = new Map<string, CategorySum>();
  for (const { categoryId, direction, certainty, amount } of entries) {
    const key = `${direction} ${categoryId}`;
    const found = all.get(key) ?? { categoryId, direction, sums: noSums(), amount: 0 };
    found.sums[certainty] += amount;
    found.amount += amount;
    all.set(key, found);
  }
  return [...all.values()]
    .filter(({ amount }) => amount)
    .sort(
      (a, b) =>
        Number(a.categoryId === null) - Number(b.categoryId === null) || b.amount - a.amount,
    );
}

/** What is late can only come from now on. */
export const dayThatCounts = (
  { on, certainty, isForecast, isRecurring }: OutlookEntry,
  today: string,
) => {
  if (on === null) return today;
  // What a month costs is spent in that month, also if its bill is missing. Otherwise all of them would pile up now.
  if (isForecast && isRecurring) return on;
  return certainty !== "done" && on < today ? today : on;
};

/** A guess that still stands: what was paid is none any more. */
export const isForecast = (data: Row<"income" | "expense">["data"]) =>
  "isForecast" in data && data.isForecast && !data.paidOn;

/** Forecasts for one time that have a bill by now, whatever day it is for. */
export const billedForecasts = (expenses: readonly Row<"expense">[]): ReadonlySet<string> => {
  const billed = new Set(expenses.flatMap(({ data }) => data.recurringId ?? []));
  return new Set(
    expenses
      .filter(({ id, data }) => isForecast(data) && !data.rhythm && billed.has(id))
      .map(({ id }) => id),
  );
};

/** A draft is worth only as much as what it is for: nobody has agreed to it yet if it stands alone. */
function isAgreed({ proposalId, incomeId }: Row<"invoice">["data"], data: OutlookData) {
  const proposal = data.proposal.find(({ id }) => id === proposalId);
  const income = data.income.find(({ id }) => id === incomeId);
  return proposal?.data.status === "accepted" || income?.data.probability === 100;
}

function entriesOfInvoices(all: OutlookData, today: string): OutlookEntry[] {
  const { invoice, line_item } = all;
  return invoice.flatMap(({ id, data }): OutlookEntry[] => {
    // What was paid for an invoice that is cancelled belongs to the next one, or has to go back.
    if (data.kind === "cancellation" || data.status === "cancelled") return [];
    const amounts = amountsOfInvoice({ id, data }, invoice, line_item);
    const { payable, gross } = amounts;
    const withoutTax = (amount: number) => withoutTaxOf(amounts, amount);
    const common = {
      id,
      type: "invoice" as const,
      direction: "in" as const,
      title: data.title,
      probability: 100,
      isRecurring: false,
      isForecast: false,
      categoryId: data.categoryId,
      companyId: data.companyId,
    };
    const paid = data.payments.map(({ on, amount }): OutlookEntry => {
      const counted = withoutTax(amount);
      return { ...common, certainty: "done", amount: counted, full: counted, on, isOverdue: false };
    });
    if (data.status === "paid" || !gross) return paid;
    const open = withoutTax(payable - receivedOf(data.payments));
    if (open <= 0) return paid;
    const on = data.dueOn ?? addDays(today, data.paymentDays);
    const certainty = data.status === "issued" || isAgreed(data, all) ? "fixed" : "possible";
    return [...paid, { ...common, certainty, amount: open, full: open, on, isOverdue: on < today }];
  });
}

/** What an invoice adds up to, without the advances that it deducts: they are invoices of their own. */
export function amountsOfInvoice(
  { id, data }: Row<"invoice">,
  invoices: readonly Row<"invoice">[],
  items: readonly Row<"line_item">[],
) {
  if (data.issued) {
    const { net, gross, payable, advances } = data.issued;
    return { net: net - netOf(advances), gross, payable };
  }
  const advances = expectedAdvances(id, invoices, items);
  const { net, gross, payable } = totalOfInvoice(
    items.filter((item) => item.data.invoiceId === id).map((item) => item.data),
    data,
    advances,
  );
  return { net: net - netOf(advances), gross, payable };
}

/** Of what was paid of an invoice, or is still to be paid, the same part is tax as of all of it. */
export const withoutTaxOf = (
  { net, payable }: { net: number; payable: number },
  amount: number,
): number => (payable ? Math.round((amount * net) / payable) : 0);

const netOf = (advances: readonly Pick<Advance, "net">[]) =>
  advances.reduce((sum, { net }) => sum + net, 0);

/** Also those nobody has issued yet: they will be deducted all the same. */
const expectedAdvances = (
  id: string,
  invoices: readonly Row<"invoice">[],
  items: readonly Row<"line_item">[],
): Pick<Advance, "net" | "gross">[] =>
  invoices
    .filter(({ data }) => data.finalId === id && data.status !== "cancelled")
    .map(
      (advance) =>
        advance.data.issued ??
        totalOfInvoice(
          items.filter(({ data }) => data.invoiceId === advance.id).map(({ data }) => data),
          advance.data,
        ),
    );

/** The advance invoices that are deducted in this one, the first one first. */
export const advancesFor = (id: string, invoices: readonly Row<"invoice">[]): Advance[] =>
  invoices
    .filter(({ data }) => data.finalId === id && data.status !== "cancelled")
    .flatMap(({ data }) => advanceOf(data) ?? [])
    .toSorted((a, b) => a.number.localeCompare(b.number));

/** Which incomes have an invoice already: "id" for all of it, "id day" for one date. */
export function invoicedIncomes(invoices: readonly Row<"invoice">[]): ReadonlySet<string> {
  return new Set(
    invoices.flatMap(({ data: { incomeId, incomeOn, status, kind } }) =>
      incomeId && status !== "cancelled" && kind !== "cancellation"
        ? [incomeOn ? `${incomeId} ${incomeOn}` : incomeId]
        : [],
    ),
  );
}

function entriesOfMovements(data: OutlookData, end: string, today: string): OutlookEntry[] {
  const invoiced = invoicedIncomes(data.invoice);
  const billed = billedForecasts(data.expense);
  return (["income", "expense"] as const).flatMap((type) => {
    const rows: readonly (Row<"income"> | Row<"expense">)[] = data[type];
    const replaced = new Set([
      ...(type === "income" ? invoiced : []),
      ...rows.flatMap(({ data }) =>
        data.recurringId ? [`${data.recurringId} ${data.recurringOn}`] : [],
      ),
    ]);
    return rows.flatMap(({ id, data }): OutlookEntry[] => {
      const full = data.amount - data.tax;
      const { probability, rhythm, settledUntil } = data;
      const isGuess = isForecast(data);
      const entryOf = (on: string, isPaid: boolean): OutlookEntry => ({
        id,
        type,
        direction: type === "income" ? "in" : "out",
        title: data.title,
        certainty: isPaid ? "done" : probability === 100 && !isGuess ? "fixed" : "possible",
        amount: isPaid ? full : Math.round((full * probability) / 100),
        full,
        probability,
        on,
        isOverdue: !isPaid && !isGuess && on < today,
        isRecurring: rhythm !== null || data.recurringId !== null,
        isForecast: !isPaid && isGuess,
        categoryId: data.categoryId,
        companyId: data.companyId,
      });
      if (!rhythm) {
        if (invoiced.has(id) || billed.has(id)) return [];
        return [entryOf(data.paidOn ?? data.dueOn, data.paidOn !== null)];
      }
      return datesOf({ startsOn: data.dueOn, endsOn: data.endsOn, rhythm }, end)
        .filter((on) => !replaced.has(`${id} ${on}`))
        .map((on) => entryOf(on, settledUntil !== null && on <= settledUntil));
    });
  });
}

/** Not one of the dates of what comes again and again. */
const isOnce = ({ rhythm, recurringId }: Row<"income">["data"]) => !rhythm && !recurringId;
/** Whether an invoice stands for something that was offered once. */
const isCharged = ({ status, kind, incomeOn }: Row<"invoice">["data"]) =>
  status !== "cancelled" && kind !== "cancellation" && !incomeOn;

/**
 * Whether there is an invoice or an income for an opportunity that was won without an accepted proposal. If nothing connects
 * them, the company has to do: better than to count the same money twice.
 */
export function isBilled(
  { id, data: { companyId } }: Row<"opportunity">,
  data: Pick<OutlookData, "income" | "invoice" | "proposal" | "reference">,
): boolean {
  const own = new Set(
    data.proposal.filter((each) => each.data.opportunityId === id).map((each) => each.id),
  );
  const linked = new Set(
    data.reference.flatMap(({ data: { fromId, toId } }) =>
      fromId === id ? [toId] : toId === id ? [fromId] : [],
    ),
  );
  return [...data.income, ...data.invoice].some(
    (row) =>
      linked.has(row.id) ||
      (row.data.proposalId
        ? own.has(row.data.proposalId)
        : companyId !== null && row.data.companyId === companyId),
  );
}

/**
 * What nobody has planned or charged yet: open opportunities, and proposals that belong to none, as far as they are likely.
 * What was won or accepted is certain from that moment on, or the sums would go down with good news.
 */
function entriesOfChances(data: OutlookData, end: string, today: string): OutlookEntry[] {
  const itemsOf = (id: string) =>
    data.line_item.filter((item) => item.data.proposalId === id).map((item) => item.data);
  /** Without VAT: once, and what comes again and again until the end. */
  const worthOf = (proposal: Row<"proposal">, on: string | null) => {
    const { net, recurring } = totalOf(itemsOf(proposal.id), proposal.data.discount);
    const isPlanned = data.income.some(
      ({ data }) => data.proposalId === proposal.id && data.rhythm !== null,
    );
    // It cannot have begun before it was agreed on.
    const startsOn = on && on > today ? on : today;
    const times = recurring.flatMap(({ rhythm, net }) =>
      datesOf({ startsOn, endsOn: null, rhythm }, end).map((on) => ({ on, net })),
    );
    return { net, times: isPlanned ? [] : times };
  };
  const invoiced = invoicedIncomes(data.invoice);
  /** Without VAT: what of it is planned or charged already, and counted there. */
  const planned = (proposalIds: ReadonlySet<string>) => {
    const isOfThem = (row: Row<"income"> | Row<"invoice">) =>
      row.data.proposalId !== null && proposalIds.has(row.data.proposalId);
    const incomes = data.income
      .filter((row) => isOfThem(row) && isOnce(row.data) && !invoiced.has(row.id))
      .map(({ data }) => data.amount - data.tax);
    const invoices = data.invoice
      .filter((row) => isOfThem(row) && isCharged(row.data))
      .map((row) => amountsOfInvoice(row, data.invoice, data.line_item).net);
    return [...incomes, ...invoices].reduce((sum, net) => sum + net, 0);
  };

  const ofOpportunities = data.opportunity.flatMap(({ id, data: opportunity }): OutlookEntry[] => {
    if (opportunity.stage === "lost") return [];
    const own = data.proposal.filter(({ data }) => data.opportunityId === id);
    const accepted = own.filter(({ data }) => data.status === "accepted");
    const isAgreed = opportunity.stage === "won" || accepted.length > 0;
    if (isAgreed && !accepted.length && isBilled({ id, data: opportunity }, data)) return [];
    const newest = own
      .filter(({ id, data }) => data.status !== "declined" && itemsOf(id).length > 0)
      .toSorted((a, b) => (b.data.number ?? 0) - (a.data.number ?? 0))[0];
    const { closesOn } = opportunity;
    // What was offered is more exact than what somebody guessed in the beginning.
    const offered = accepted.length ? accepted : newest ? [newest] : [];
    const worths = offered.map((each) => worthOf(each, closesOn));
    const net = worths.length
      ? worths.reduce((sum, worth) => sum + worth.net, 0)
      : (opportunity.amount ?? 0);
    const left = Math.max(0, net - planned(new Set(own.map(({ id }) => id))));
    return chancesOf({
      id,
      type: "opportunity",
      title: opportunity.name,
      companyId: opportunity.companyId,
      categoryId:
        offered.find(({ data }) => data.categoryId)?.data.categoryId ?? opportunity.categoryId,
      probability: isAgreed ? 100 : chanceOf(opportunity),
      certainty: isAgreed ? "fixed" : "possible",
      once: { on: isAgreed ? fromNowOn(closesOn, today) : closesOn, net: left },
      times: worths.flatMap((worth) => worth.times),
    });
  });
  const opportunities = new Set(data.opportunity.map(({ id }) => id));
  const ofProposals = data.proposal.flatMap((proposal): OutlookEntry[] => {
    const { status, opportunityId, title, companyId, categoryId, validUntil } = proposal.data;
    const isAgreed = status === "accepted";
    if (!isAgreed && status !== "sent" && status !== "revised") return [];
    if (opportunityId && opportunities.has(opportunityId)) return [];
    const { net, times } = worthOf(proposal, isAgreed ? null : validUntil);
    return chancesOf({
      id: proposal.id,
      type: "proposal",
      title,
      companyId,
      categoryId,
      probability: isAgreed ? 100 : CHANCE_OF_PROPOSAL,
      certainty: isAgreed ? "fixed" : "possible",
      once: {
        on: isAgreed ? today : validUntil,
        net: Math.max(0, net - planned(new Set([proposal.id]))),
      },
      times,
    });
  });
  return [...ofOpportunities, ...ofProposals];
}

/** Nobody has said when it will be paid, only that it will. */
const fromNowOn = (day: string | null, today: string) => (day && day > today ? day : today);

interface Chance
  extends Pick<
    OutlookEntry,
    "id" | "type" | "title" | "companyId" | "categoryId" | "probability" | "certainty"
  > {
  once: { on: string | null; net: number };
  times: { on: string; net: number }[];
}

const chancesOf = ({ once, times, ...chance }: Chance): OutlookEntry[] =>
  [{ ...once, isRecurring: false }, ...times.map((each) => ({ ...each, isRecurring: true }))].map(
    ({ on, net, isRecurring }) => ({
      ...chance,
      direction: "in",
      amount: Math.round((net * chance.probability) / 100),
      full: net,
      on,
      isOverdue: false,
      isRecurring,
      isForecast: false,
    }),
  );

/**
 * How much of a proposal has been paid, is on its way, and is neither planned nor charged yet. Below zero, it is more than
 * was offered. What is paid again and again is not part of it, see `totalOf`.
 */
export function billingOf(
  proposalId: string,
  gross: number,
  data: Pick<OutlookData, "income" | "invoice" | "line_item">,
) {
  let [paid, planned] = [0, 0];
  const invoiced = invoicedIncomes(data.invoice);
  for (const invoice of data.invoice) {
    const { proposalId: about, status, payments } = invoice.data;
    if (about !== proposalId || !isCharged(invoice.data)) continue;
    const received = receivedOf(payments);
    paid += received;
    if (status === "paid") continue;
    planned += amountsOfInvoice(invoice, data.invoice, data.line_item).payable - received;
  }
  for (const { id, data: income } of data.income) {
    if (income.proposalId !== proposalId || !isOnce(income)) continue;
    if (invoiced.has(id)) continue;
    if (income.paidOn) paid += income.amount;
    else planned += income.amount;
  }
  return { paid, planned, unplanned: gross - paid - planned };
}
