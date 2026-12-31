import {
  amountsOfInvoice,
  billedForecasts,
  datesOf,
  invoicedIncomes,
  isForecast,
  openOf,
  passedOnIn,
  paymentRhythms,
  receivedOf,
  withoutTaxOf,
} from "@unite/contracts";
import { useMemo } from "react";
import { WITHOUT } from "@/lib/categories";
import { nameOfOption } from "@/lib/fields";
import { dayOfMoney, type Invoice, isInvoice, isMovement, type Movement } from "@/lib/finances";
import { locale, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useList } from "./use-sync";
import { useToday } from "./use-today";

export type MoneyView = "" | "done" | "regular" | "forecast" | "invoices";

export interface MoneyRow {
  entity: Movement | Invoice;
  /** Without VAT: that is only passed on. */
  amount: number;
  /** The day it is about: of a forecast, the first one without a bill. */
  day: string;
}

export interface MoneyGroup {
  id: string;
  title: string;
  isLate: boolean;
  rows: MoneyRow[];
  /** Without what is only passed on, such as VAT for the tax office. */
  sum: number;
}

const monthName = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });

/** All that comes in, or all that goes out, in the parts that people look for. */
export function useMoneyList(
  type: "income" | "expense",
  view: MoneyView,
  { category, find }: { category: string; find: string },
) {
  const today = useToday();
  const movements = useList(type) as readonly Movement[];
  const everyInvoice = useList("invoice");
  const invoices = type === "income" ? everyInvoice : NONE;
  const items = useList("line_item");
  const categories = useList("category");
  const groups = useMemo(() => {
    const invoiced = invoicedIncomes(invoices);
    const billed = type === "expense" ? billedForecasts(expensesIn(movements)) : new Set<string>();
    const replaced = replacedDates(movements);
    const dayIn = (entity: Movement | Invoice) =>
      (view === "forecast" && isMovement(entity) && nextDateOf(entity, replaced, today)) ||
      dayOf(entity, view);
    const amountOf = (entity: Movement | Invoice) => {
      if (!isInvoice(entity)) return entity.data.amount - entity.data.tax;
      const { data } = entity;
      const amounts = amountsOfInvoice(entity, invoices, items);
      if (view === "done") return withoutTaxOf(amounts, receivedOf(data.payments));
      if (view === "" && data.status === "issued") return withoutTaxOf(amounts, openOf(data));
      return amounts.net;
    };
    const isShown = (entity: Movement | Invoice) => {
      if (isInvoice(entity)) {
        const { status, kind, payments } = entity.data;
        if (view === "invoices") return true;
        if (view === "done") return payments.length > 0 && status !== "cancelled";
        return (
          view === "" && kind !== "cancellation" && (status === "draft" || status === "issued")
        );
      }
      const { rhythm, paidOn } = entity.data;
      if (view === "regular") return rhythm !== null;
      if (view === "forecast") {
        if (!isForecast(entity.data) || billed.has(entity.id)) return false;
        return !rhythm || nextDateOf(entity, replaced, today) !== undefined;
      }
      if (rhythm !== null || view === "invoices" || isForecast(entity.data)) return false;
      // Its invoice stands for it.
      if (view === "") return !paidOn && !invoiced.has(entity.id);
      return paidOn !== null;
    };
    const passedOn = passedOnIn(categories);
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = [...invoices, ...movements]
      .filter(isShown)
      .filter((entity) => {
        const { categoryId } = entity.data;
        const known = categoryId && categories.some(({ id }) => id === categoryId);
        if (category && (known ? categoryId : WITHOUT) !== category) return false;
        const number = "number" in entity.data ? (entity.data.number ?? "") : "";
        const text = `${titleOf(entity)} ${number}`.toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .map((entity) => ({ entity, amount: amountOf(entity), day: dayIn(entity) }));
    const isNewestFirst = view === "done" || view === "invoices";
    rows.sort((a, b) => (isNewestFirst ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));

    const found = new Map<string, MoneyGroup>();
    for (const row of rows) {
      const { id, title, isLate = false } = groupOf(row.entity, row.day, view, today);
      const group = found.get(id) ?? { id, title, isLate, rows: [], sum: 0 };
      group.rows.push(row);
      if (!passedOn.has(row.entity.data.categoryId)) group.sum += row.amount;
      found.set(id, group);
    }
    const all = [...found.values()];
    if (view !== "regular") return all;
    const rank = ({ id }: MoneyGroup) => (paymentRhythms as readonly string[]).indexOf(id);
    return all.sort((a, b) => rank(a) - rank(b));
  }, [type, movements, invoices, items, categories, view, category, find, today]);
  return { groups, isEmpty: !movements.length && !invoices.length };
}

const NONE: readonly Invoice[] = [];

/** Of an invoice nobody has issued, the day is only a guess: it stands where it was begun. */
const dayOf = (entity: Movement | Invoice, view: MoneyView) =>
  view === "invoices" && isInvoice(entity)
    ? `${entity.data.issuedOn ?? "9999"} ${entity.data.number ?? ""}`
    : dayOfMoney(entity);

function groupOf(entity: Movement | Invoice, day: string, view: MoneyView, today: string) {
  if (view === "regular") {
    const rhythm = ("rhythm" in entity.data && entity.data.rhythm) || "monthly";
    const { endsOn } = entity.data as Movement["data"];
    if (endsOn && endsOn < today) return { id: "over", title: t("Ended") };
    return { id: rhythm, title: nameOfOption(rhythm) };
  }
  if (isInvoice(entity) && entity.data.status === "draft")
    return { id: "draft", title: t("Drafts") };
  if (view === "forecast" && day <= today) return { id: "missing", title: t("Bill is missing") };
  if (view === "" && day < today) return { id: "late", title: t("Overdue"), isLate: true };
  const month = day.slice(0, 7);
  return { id: month, title: monthName(`${month}-01`) };
}

const expensesIn = (movements: readonly Movement[]) =>
  movements.filter((each) => each.type === "expense");

const replacedDates = (movements: readonly Movement[]): ReadonlySet<string> =>
  new Set(
    movements.flatMap(({ data }) =>
      data.recurringId ? [`${data.recurringId} ${data.recurringOn}`] : [],
    ),
  );

/** Dates that have an invoice or an entry of their own: that says how it stands with them. */
export function useReplacedDates(type: "income" | "expense"): ReadonlySet<string> {
  const movements = useList(type) as readonly Movement[];
  const invoices = useList("invoice");
  return useMemo(
    () =>
      new Set([
        ...(type === "income" ? invoicedIncomes(invoices) : []),
        ...replacedDates(movements),
      ]),
    [type, movements, invoices],
  );
}

/** When something that comes again and again is due next. */
export function nextDateOf(
  { id, data }: Movement,
  replaced: ReadonlySet<string>,
  today: string,
): string | undefined {
  if (!data.rhythm) return undefined;
  const { dueOn, endsOn, rhythm, settledUntil } = data;
  const end = `${Number(today.slice(0, 4)) + 2}-12-31`;
  return datesOf({ startsOn: dueOn, endsOn, rhythm }, end).find(
    (on) => (!settledUntil || on > settledUntil) && !replaced.has(`${id} ${on}`),
  );
}
