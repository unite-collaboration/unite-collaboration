import {
  addMonths,
  type EntityDataByType,
  findMentions,
  forecast,
  totalOf,
} from "@unite/contracts";
import { describe, expect, it } from "vitest";

type Payment = EntityDataByType["payment"];
const payment = (data: Partial<Payment>): Payment => ({
  title: "Payment",
  direction: "in",
  amount: 1_000,
  dueOn: "2026-01-05",
  paidOn: null,
  rhythm: "once",
  repeatsUntil: null,
  probability: 100,
  companyId: null,
  projectId: null,
  proposalId: null,
  notes: "",
  ...data,
});
const today = "2026-01-01";
const balances = [
  { on: "2025-12-01", amount: 1 },
  { on: "2025-12-31", amount: 10_000 },
  { on: "2026-02-01", amount: 99 },
];
const ends = (payments: Payment[], weeks = 4) =>
  forecast(balances, payments, today, weeks).map(({ balance }) => balance);

describe("forecast", () => {
  it("starts from the newest known balance", () => {
    expect(ends([])).toEqual([10_000, 10_000, 10_000, 10_000]);
  });

  it("puts payments into their week, weighted with their probability", () => {
    expect(
      ends([
        payment({ dueOn: "2026-01-08", probability: 50 }),
        payment({ dueOn: "2026-01-15", direction: "out", amount: 300 }),
        payment({ dueOn: "2026-01-29" }),
      ]),
    ).toEqual([10_000, 10_500, 10_200, 10_200]);
  });

  it("expects what is overdue right away, and counts nothing twice", () => {
    expect(
      ends([
        payment({ dueOn: "2025-11-01" }),
        // Part of the balance of that day already.
        payment({ dueOn: "2025-12-01", paidOn: "2025-12-31" }),
        // Paid since.
        payment({ dueOn: "2025-12-01", paidOn: "2026-01-01", amount: 7 }),
      ]),
    ).toEqual([11_007, 11_007, 11_007, 11_007]);
  });

  it("repeats payments until they end", () => {
    const rent = payment({
      direction: "out",
      dueOn: "2025-10-31",
      rhythm: "monthly",
      paidOn: "2025-12-31",
    });
    expect(forecast(balances, [rent], today, 13).reduce((sum, week) => sum + week.out, 0)).toBe(
      3_000,
    );
    const ending = { ...rent, repeatsUntil: "2026-02-15" };
    expect(forecast(balances, [ending], today, 13).reduce((sum, week) => sum + week.out, 0)).toBe(
      1_000,
    );
  });
});

it("keeps to the end of the month, also after a short one", () => {
  expect([1, 2, 13].map((months) => addMonths("2026-01-31", months))).toEqual([
    "2026-02-28",
    "2026-03-31",
    "2027-02-28",
  ]);
});

it("rounds tax once per rate", () => {
  const item = { proposalId: "", title: "", description: "", position: 0, unit: "" };
  expect(
    totalOf([
      { ...item, quantity: 1, unitPrice: 33, taxRate: 20 },
      { ...item, quantity: 1, unitPrice: 33, taxRate: 20 },
      { ...item, quantity: 2.5, unitPrice: 101, taxRate: 10 },
    ]),
  ).toEqual({ net: 319, tax: 38, gross: 357 });
});

it("finds who is mentioned", () => {
  const actor = (name: string, ownerId: string | null = null) => ({
    id: name,
    kind: "human" as const,
    name,
    ownerId,
    disabled: false,
  });
  const actors = [actor("Anna"), actor("Anna Maria"), actor("Örs"), actor("Bot", "Anna")];
  const found = (text: string) => findMentions(text, actors).map(({ actor }) => actor.name);
  expect(found("@anna maria and @Örs, (@Anna)!")).toEqual(["Anna Maria", "Örs", "Anna"]);
  expect(found("@Annabelle, mail@anna.example, @Bot, @@Anna")).toEqual([]);
});
