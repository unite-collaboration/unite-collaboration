import {
  addMonths,
  billingOf,
  type EntityDataByType,
  findMentions,
  forecast,
  mentionsIn,
  totalOf,
} from "@unite/contracts";
import { describe, expect, it } from "vitest";

type Payment = EntityDataByType["payment"];
const payment = (data: Partial<Payment>): Payment => ({
  title: "Payment",
  direction: "in",
  category: null,
  amount: 1_000,
  dueOn: "2026-01-05",
  paidOn: null,
  recurringId: null,
  recurringOn: null,
  probability: 100,
  companyId: null,
  contactId: null,
  projectId: null,
  proposalId: null,
  ...data,
});
type Recurring = EntityDataByType["recurring_payment"];
const rent: Recurring = {
  title: "Rent",
  direction: "out",
  category: null,
  amount: 1_000,
  rhythm: "monthly",
  startsOn: "2025-10-31",
  endsOn: null,
  settledUntil: "2025-12-31",
  probability: 100,
  companyId: null,
  contactId: null,
  projectId: null,
  proposalId: null,
};
const today = "2026-01-01";
const balances = [
  { on: "2025-12-01", amount: 1 },
  { on: "2025-12-31", amount: 10_000 },
  { on: "2026-02-01", amount: 99 },
];
const ends = (payments: Payment[], weeks = 4) =>
  forecast(balances, payments, [], today, weeks).map(({ balance }) => balance);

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

  const paidOut = (data: Partial<Recurring>, payments: Payment[] = []) =>
    forecast(balances, payments, [{ id: "rent", data: { ...rent, ...data } }], today, 13)
      .map((week) => week.out)
      .filter(Boolean);

  it("repeats payments until they end", () => {
    expect(paidOut({})).toEqual([1_000, 1_000, 1_000]);
    expect(paidOut({ endsOn: "2026-02-15" })).toEqual([1_000]);
    // Nobody has said that November and December were paid.
    expect(paidOut({ settledUntil: "2025-10-31" })).toEqual([2_000, 1_000, 1_000, 1_000]);
    expect(paidOut({ rhythm: "quarterly", probability: 50 })).toEqual([500]);
  });

  it("lets a single date turn out differently", () => {
    const february = { direction: "out", recurringId: "rent", recurringOn: "2026-02-28" } as const;
    const changed = payment({ ...february, amount: 1_300, dueOn: "2026-02-28" });
    expect(paidOut({}, [changed])).toEqual([1_000, 1_300, 1_000]);
    // Skipped, moved, and paid in two parts.
    expect(paidOut({}, [{ ...changed, amount: 0 }])).toEqual([1_000, 1_000]);
    expect(paidOut({}, [{ ...changed, dueOn: "2026-01-30" }])).toEqual([2_300, 1_000]);
    expect(paidOut({}, [changed, { ...changed, amount: 1 }])).toEqual([1_000, 1_301, 1_000]);
    // Of another one, so this one goes on as planned.
    expect(paidOut({}, [{ ...changed, recurringId: "other" }])).toEqual([1_000, 2_300, 1_000]);
    // Paid differently before the balance was noted: neither counts again.
    const december = { ...changed, recurringOn: "2025-12-31", paidOn: "2025-12-30" };
    expect(paidOut({ settledUntil: "2025-11-30" }, [december])).toEqual([1_000, 1_000, 1_000]);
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
  const item = {
    proposalId: "",
    title: "",
    description: "",
    position: "a0",
    unit: "",
    maxQuantity: null,
    rhythm: null,
  };
  expect(
    totalOf([
      { ...item, quantity: 1, unitPrice: 33, taxRate: 20 },
      { ...item, quantity: 1, unitPrice: 33, taxRate: 20 },
      { ...item, quantity: 2.5, unitPrice: 101, taxRate: 10 },
    ]),
  ).toEqual({ discount: 0, net: 319, tax: 38, gross: 357, recurring: [] });
  // The discount comes off before the tax, for each rate.
  const items = [
    { ...item, quantity: 1, unitPrice: 10_000, taxRate: 20 },
    { ...item, quantity: 1, unitPrice: 5_005, taxRate: 10 },
  ];
  const reduced = { discount: 1_501, net: 13_504, tax: 2_250, gross: 15_754 };
  expect(totalOf(items, 10)).toEqual({ ...reduced, recurring: [] });
  // What is paid every month is never mixed with what is paid once.
  const monthly = {
    ...item,
    quantity: 1,
    unitPrice: 1_000,
    taxRate: 20,
    rhythm: "monthly" as const,
  };
  expect(totalOf([...items, monthly], 10)).toEqual({
    ...reduced,
    recurring: [{ rhythm: "monthly", discount: 100, net: 900, tax: 180, gross: 1_080 }],
  });
  expect(totalOf(items, 100)).toMatchObject({ net: 0, gross: 0 });
});

describe("mentions", () => {
  const actor = (id: string, name = id, ownerId: string | null = null) => ({
    id,
    kind: "human" as const,
    name,
    ownerId,
    disabled: false,
    photo: null,
  });

  it("are found by name", () => {
    const actors = [actor("Anna"), actor("Anna Maria"), actor("Örs"), actor("Bot", "Bot", "Anna")];
    const found = (text: string) => findMentions(text, actors).map(({ actor }) => actor.name);
    expect(found("@anna maria and @Örs, (@Anna)!")).toEqual(["Anna Maria", "Örs", "Anna"]);
    expect(found("@Annabelle, mail@anna.example, @Bot, @@Anna")).toEqual([]);
  });

  it("stay with the person, whatever they and others are called later", () => {
    const [text, before] = ["@Anna and @Ben", [actor("1", "Anna"), actor("2", "Ben")]];
    const mentions = mentionsIn(text, before);
    expect(mentions).toEqual([
      { actorId: "1", name: "Anna" },
      { actorId: "2", name: "Ben" },
    ]);
    const later = [actor("1", "Anna Huber"), actor("2", "Ben"), actor("3", "Anna")];
    const ids = findMentions(text, later, mentions).map((found) => found.actor.id);
    expect(ids).toEqual(["1", "2"]);
    // Writing on in the text changes nothing about that. Taking a name out does.
    expect(mentionsIn(`${text}!`, later, mentions)).toEqual(mentions);
    expect(mentionsIn("@Ben", later, mentions)).toEqual([mentions[1]]);
  });

  it("can tell people with the same name apart", () => {
    const twins = [actor("1", "Anna"), actor("2", "Anna")];
    const second = { actorId: "2", name: "Anna" };
    expect(mentionsIn("@Anna", twins)).toEqual([{ actorId: "1", name: "Anna" }]);
    expect(mentionsIn("@Anna", twins, [second])).toEqual([second]);
    const both = [second, { actorId: "1", name: "Anna" }];
    expect(mentionsIn("@Anna and @Anna", twins, both)).toEqual(both);
    // Agents and strangers do not get in this way.
    const claims = [{ actorId: "9", name: "Anna" }];
    expect(mentionsIn("@Anna", twins, claims)).toEqual([{ actorId: "1", name: "Anna" }]);
  });
});

it("knows what of a proposal is paid, planned and still without a payment", () => {
  const parts = [
    payment({ amount: 3_000, paidOn: today }),
    payment({ amount: 4_000 }),
    payment({ amount: 500, direction: "out", paidOn: today }),
  ];
  expect(billingOf(10_000, parts)).toEqual({ paid: 2_500, planned: 4_000, unplanned: 3_500 });
  expect(billingOf(1_000, parts).unplanned).toBe(-5_500);
});
