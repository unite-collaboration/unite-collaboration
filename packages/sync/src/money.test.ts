import {
  addMonths,
  billingOf,
  byCategory,
  contentOfInvoice,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  findMentions,
  fromFieldText,
  inWords,
  isIban,
  isInvoiceLate,
  mentionsIn,
  type OutlookData,
  openOf,
  outlook,
  partsOfAddress,
  settingsDefaults,
  toFieldText,
  totalOf,
  totalOfInvoice,
} from "@unite/contracts";
import { describe, expect, it } from "vitest";

const today = "2026-01-15";
const none: OutlookData = {
  income: [],
  expense: [],
  invoice: [],
  line_item: [],
  proposal: [],
  opportunity: [],
  reference: [],
  category: [],
};
/** Rows with ids such as "income 0", made of what is said here and the defaults for everything else. */
const rows = <T extends EntityType>(type: T, ...all: Partial<EntityDataByType[T]>[]) =>
  all.map((data, index) => ({
    id: `${type} ${index}`,
    data: { title: type, ...entityDefinitions[type].defaults, ...data } as EntityDataByType[T],
  }));
const income = (...all: Partial<EntityDataByType["income"]>[]) => ({
  income: rows(
    "income",
    ...all.map((data) => ({ amount: 1_200, tax: 200, dueOn: today, ...data })),
  ),
});
const expense = (...all: Partial<EntityDataByType["expense"]>[]) => ({
  expense: rows(
    "expense",
    ...all.map((data) => ({ amount: 1_000, tax: 0, dueOn: today, ...data })),
  ),
});
const look = (data: Partial<OutlookData>, from = "2026-01-01", months = 3) =>
  outlook({ ...none, ...data }, from, months, today);

describe("outlook", () => {
  it("says what is in each category, and can be narrowed down to some of them", () => {
    const data = {
      ...income({ categoryId: "category 0" }, { categoryId: "category 0", probability: 50 }, {}),
      ...expense({ categoryId: "category 1" }, { categoryId: "gone" }),
      category: rows("category", { kind: "income" }, { kind: "expense" }),
    };
    const { entries } = look(data);
    expect(byCategory(entries).map(({ sums: _, ...each }) => each)).toEqual([
      { categoryId: "category 0", direction: "in", amount: 1_500 },
      { categoryId: "category 1", direction: "out", amount: 1_000 },
      { categoryId: null, direction: "in", amount: 1_000 },
      // It was deleted.
      { categoryId: null, direction: "out", amount: 1_000 },
    ]);
    const only = (...ids: (string | null)[]) => {
      const result = outlook({ ...none, ...data }, "2026-01-01", 3, today, ids);
      return [result.in, result.out].map(({ done, fixed, possible }) => done + fixed + possible);
    };
    expect(only("category 0")).toEqual([1_500, 0]);
    expect(only("category 0", "category 1")).toEqual([1_500, 1_000]);
    expect(only(null)).toEqual([1_000, 1_000]);
  });

  it("takes the category of an opportunity from what was offered for it", () => {
    const category = rows("category", { kind: "income" }, { kind: "income" });
    const opportunity = rows("opportunity", { amount: 100, categoryId: "category 0" });
    const categoriesOf = (data: Partial<OutlookData>) =>
      look({ category, opportunity, ...data }).entries.map(({ categoryId }) => categoryId);
    expect(categoriesOf({})).toEqual(["category 0"]);
    const proposal = rows("proposal", {
      status: "sent",
      opportunityId: "opportunity 0",
      categoryId: "category 1",
    });
    const line_item = rows("line_item", { proposalId: "proposal 0", unitPrice: 100 });
    expect(categoriesOf({ proposal, line_item })).toEqual(["category 1"]);
  });

  it("tells apart what is done, what is certain and what is only possible, without tax", () => {
    const { months, in: sums } = look({
      category: rows("category", { kind: "income", isPassedOn: true }),
      ...income(
        { paidOn: "2026-01-03" },
        { dueOn: "2026-02-10" },
        { dueOn: "2026-03-01", probability: 50 },
        { dueOn: "2026-04-01" },
        // Only passes through.
        { categoryId: "category 0" },
      ),
    });
    expect(sums).toEqual({ done: 1_000, fixed: 1_000, possible: 500 });
    expect(months.map((month) => month.in)).toEqual([
      { done: 1_000, fixed: 0, possible: 0 },
      { done: 0, fixed: 1_000, possible: 0 },
      { done: 0, fixed: 0, possible: 500 },
    ]);
  });

  it("expects what is overdue from now on", () => {
    const late = income({ dueOn: "2025-11-01" });
    expect(look(late).months[0]?.in.fixed).toBe(1_000);
    expect(look(late).entries).toMatchObject([{ isOverdue: true, on: "2025-11-01" }]);
    // It has not come in that year, whatever was planned.
    expect(look(late, "2025-01-01", 12).in.fixed).toBe(0);
  });

  const outOf = (data: Partial<EntityDataByType["expense"]>, ...others: (typeof data)[]) => {
    const rent = { rhythm: "monthly", dueOn: "2025-10-31", settledUntil: "2025-12-31" } as const;
    return look(expense({ ...rent, ...data }, ...others)).months.map(({ out }) => out.fixed);
  };

  it("repeats what comes again and again until it ends", () => {
    expect(outOf({})).toEqual([1_000, 1_000, 1_000]);
    expect(outOf({ endsOn: "2026-02-15" })).toEqual([1_000, 0, 0]);
    // Nobody has said that November and December were paid.
    expect(outOf({ settledUntil: "2025-10-31" })).toEqual([3_000, 1_000, 1_000]);
    expect(outOf({ rhythm: "quarterly" })).toEqual([1_000, 0, 0]);
  });

  it("lets a single date turn out differently", () => {
    const own = { recurringId: "expense 0", recurringOn: "2026-02-28", dueOn: "2026-02-28" };
    expect(outOf({}, { ...own, amount: 1_300 })).toEqual([1_000, 1_300, 1_000]);
    // Skipped, moved, and paid in two parts.
    expect(outOf({}, { ...own, amount: 0 })).toEqual([1_000, 0, 1_000]);
    expect(outOf({}, { ...own, dueOn: "2026-01-30" })).toEqual([2_000, 0, 1_000]);
    expect(outOf({}, own, { ...own, amount: 1 })).toEqual([1_000, 1_001, 1_000]);
    // Of another one, so this one goes on as planned.
    expect(outOf({}, { ...own, recurringId: "other" })).toEqual([1_000, 2_000, 1_000]);
  });

  const work = { title: "Work", unitPrice: 10_000, taxRate: 20 };
  it("counts a forecast until its bill is there, date by date", () => {
    const servers = {
      title: "Servers",
      isForecast: true,
      amount: 200,
      rhythm: "monthly",
      dueOn: "2025-12-05",
    } as const;
    const { months } = look(expense(servers), "2025-12-01", 3);
    // Without a bill, it stays in its own month instead of piling up in this one.
    expect(months.map(({ out }) => out.possible)).toEqual([200, 200, 200]);
    const { entries, out } = look(
      expense(
        servers,
        { amount: 231, recurringId: "expense 0", recurringOn: "2026-01-05", dueOn: "2026-01-19" },
        { amount: 0, recurringId: "expense 0", recurringOn: "2026-02-05" },
      ),
    );
    expect(out).toEqual({ done: 0, fixed: 231, possible: 200 });
    expect(entries.filter(({ isOverdue }) => isOverdue)).toEqual([]);
    expect(entries.filter(({ isForecast }) => isForecast).map(({ on }) => on)).toEqual([
      "2026-03-05",
    ]);
  });

  it("lets a bill take the place of a forecast for one time, whatever it says", () => {
    const consulting = { isForecast: true, amount: 4_000, dueOn: "2026-03-01" };
    const bill = {
      amount: 3_850,
      dueOn: "2026-02-20",
      recurringId: "expense 0",
      recurringOn: "2026-03-01",
    };
    expect(look(expense(consulting)).out).toEqual({ done: 0, fixed: 0, possible: 4_000 });
    expect(look(expense(consulting, bill)).out).toEqual({ done: 0, fixed: 3_850, possible: 0 });
    // It was moved after the bill had come.
    expect(look(expense({ ...consulting, dueOn: "2026-03-15" }, bill)).out.possible).toBe(0);
    // Paid without a bill, it is no guess any more.
    expect(look(expense({ ...consulting, paidOn: "2026-01-10" })).out.done).toBe(4_000);
    // Nobody has done it yet, so it can only come from now on.
    const [january] = look(expense({ ...consulting, dueOn: "2025-11-01" })).months;
    expect(january?.out.possible).toBe(4_000);
  });

  it("lets an invoice take the place of what was planned", () => {
    const plan = income(
      { amount: 12_000, tax: 2_000, dueOn: "2026-02-01" },
      { amount: 12_000, tax: 2_000, rhythm: "monthly", dueOn: "2026-01-20" },
    );
    const items = [0, 1].map((index) => ({ ...work, invoiceId: `invoice ${index}` }));
    const invoice = rows(
      "invoice",
      { incomeId: "income 0" },
      { incomeId: "income 1", incomeOn: "2026-02-20" },
    );
    // Two drafts, January and March.
    expect(look({ ...plan, invoice, line_item: rows("line_item", ...items) }).in.fixed).toBe(
      40_000,
    );
    expect(look(plan).in.fixed).toBe(40_000);
  });

  it("splits what was paid of an invoice from what is still open", () => {
    const parts = {
      invoice: { ...entityDefinitions.invoice.defaults, title: "x" } as EntityDataByType["invoice"],
      items: rows("line_item", work).map(({ data }) => data),
      settings: settingsDefaults,
      buyer: undefined,
    };
    const issued = {
      ...parts.invoice,
      number: "1",
      status: "issued",
      issuedOn: "2025-12-01",
      dueOn: "2026-01-10",
      issued: contentOfInvoice(parts),
      payments: [{ on: "2026-01-05", amount: 3_000 }],
    } satisfies EntityDataByType["invoice"];
    expect(openOf(issued)).toBe(9_000);
    expect(isInvoiceLate(issued, today)).toBe(true);
    expect(look({ invoice: rows("invoice", issued) }).in).toEqual({
      done: 2_500,
      fixed: 7_500,
      possible: 0,
    });
    // Whoever says that it is paid does not wait for the rest.
    const paid = rows("invoice", { ...issued, status: "paid" });
    expect(look({ invoice: paid }).in).toEqual({ done: 2_500, fixed: 0, possible: 0 });
  });

  it("takes a draft for certain only if it is for something that was agreed on", () => {
    const about = (data: Partial<EntityDataByType["invoice"]>) => ({
      invoice: rows("invoice", { dueOn: today, ...data }),
      line_item: rows("line_item", { invoiceId: "invoice 0", unitPrice: 1_000, taxRate: 20 }),
    });
    const alone = { done: 0, fixed: 0, possible: 1_000 };
    expect(look(about({})).in).toEqual(alone);
    const proposal = (status: "sent" | "accepted") => rows("proposal", { status });
    expect(look({ ...about({ proposalId: "proposal 0" }), proposal: proposal("sent") }).in).toEqual(
      alone,
    );
    expect(
      look({ ...about({ proposalId: "proposal 0" }), proposal: proposal("accepted") }).in,
    ).toEqual({ done: 0, fixed: 1_000, possible: 0 });
  });

  it("counts what was won as certain, until something was planned or charged for it", () => {
    const won = rows("opportunity", {
      stage: "won",
      amount: 5_000,
      companyId: "company 0",
      closesOn: "2025-12-01",
    });
    const fixed = { done: 0, fixed: 5_000, possible: 0 };
    expect(look({ opportunity: won }).in).toEqual(fixed);
    // It cannot be paid in the past.
    expect(look({ opportunity: won }).entries).toMatchObject([{ on: today, certainty: "fixed" }]);
    const planned = { done: 0, fixed: 1_000, possible: 0 };
    expect(look({ opportunity: won, ...income({ companyId: "company 0" }) }).in).toEqual(planned);

    const alone = rows("opportunity", { stage: "won", amount: 5_000 });
    const both = { done: 0, fixed: 6_000, possible: 0 };
    expect(look({ opportunity: alone, ...income({}) }).in).toEqual(both);
    const reference = rows("reference", { fromId: "income 0", toId: "opportunity 0" });
    expect(look({ opportunity: alone, ...income({}), reference }).in).toEqual(planned);
  });

  it("counts an accepted proposal as certain, and only what is not charged yet", () => {
    const proposal = rows("proposal", { status: "accepted" });
    const line_item = rows("line_item", { ...work, proposalId: "proposal 0" });
    const { net } = totalOf(line_item.map(({ data }) => data));
    expect(look({ proposal, line_item }).in).toEqual({ done: 0, fixed: net, possible: 0 });
    const part = income({ proposalId: "proposal 0" });
    expect(look({ proposal, line_item, ...part }).in).toEqual({ done: 0, fixed: net, possible: 0 });
  });

  it("weighs opportunities, and counts nothing twice", () => {
    const opportunity = rows(
      "opportunity",
      { name: "Guess", stage: "lead", amount: 100_000, closesOn: "2026-02-01" },
      { name: "Offer", stage: "proposal", probability: 60, amount: 1, closesOn: "2026-03-01" },
      { name: "Someday", stage: "qualified", amount: 1_000 },
      { name: "Won", stage: "won", amount: 5_000 },
    );
    const proposal = rows(
      "proposal",
      { opportunityId: "opportunity 1", number: 1, status: "sent" },
      { number: 2, status: "sent", validUntil: "2026-02-02" },
      { number: 3, status: "draft" },
    );
    const line_item = rows(
      "line_item",
      { ...work, proposalId: "proposal 0" },
      { ...work, proposalId: "proposal 0", rhythm: "monthly" },
      { ...work, proposalId: "proposal 1" },
      { ...work, proposalId: "proposal 2" },
    );
    const { entries } = look({ opportunity, proposal, line_item });
    expect(
      entries.map(({ id, on, full, amount, isRecurring }) => [id, on, full, amount, isRecurring]),
    ).toEqual([
      ["opportunity 3", today, 5_000, 5_000, false],
      ["opportunity 0", "2026-02-01", 100_000, 10_000, false],
      ["proposal 1", "2026-02-02", 10_000, 5_000, false],
      ["opportunity 1", "2026-03-01", 10_000, 6_000, false],
      ["opportunity 1", "2026-03-01", 10_000, 6_000, true],
      ["opportunity 2", null, 1_000, 250, false],
    ]);
    // Half of it is planned already.
    const planned = income({ amount: 6_000, tax: 1_000, proposalId: "proposal 1" });
    const rest = look({ opportunity, proposal, line_item, ...planned }).entries;
    expect(rest.find(({ id }) => id === "proposal 1")?.full).toBe(5_000);
  });

  it("counts what was offered only once, also when it is charged", () => {
    const opportunity = rows("opportunity", {
      name: "Deal",
      stage: "negotiation",
      probability: 75,
    });
    const proposal = rows("proposal", { opportunityId: "opportunity 0", status: "accepted" });
    const line_item = rows(
      "line_item",
      { ...work, proposalId: "proposal 0" },
      { ...work, invoiceId: "invoice 0" },
      { ...work, unitPrice: 3_000, invoiceId: "invoice 1" },
    );
    const about = { proposalId: "proposal 0", dueOn: today };
    const invoice = rows("invoice", about, { ...about, kind: "advance", finalId: "invoice 0" });
    const data = { opportunity, proposal, line_item, invoice };
    // The advance is still a draft, and will be deducted all the same.
    expect(look(data).in).toEqual({ done: 0, fixed: 10_000, possible: 0 });
    expect(billingOf("proposal 0", 12_000, { income: [], ...data })).toEqual({
      paid: 0,
      planned: 12_000,
      unplanned: 0,
    });
    // One month of something else that comes again and again is not a part of it.
    const month = rows("invoice", { ...about, incomeId: "income 0", incomeOn: today });
    expect(billingOf("proposal 0", 12_000, { income: [], line_item, invoice: month }).planned).toBe(
      0,
    );
  });

  it("does not count what was paid for an invoice that was cancelled", () => {
    const cancelled = rows("invoice", {
      status: "cancelled",
      payments: [{ on: today, amount: 12_000 }],
    });
    const line_item = rows("line_item", { ...work, invoiceId: "invoice 0" });
    expect(look({ invoice: cancelled, line_item }).in.done).toBe(0);
  });

  it("begins what was offered every month from now on", () => {
    const line_item = rows("line_item", { ...work, proposalId: "proposal 0", rhythm: "monthly" });
    const proposal = rows("proposal", { opportunityId: "opportunity 0", status: "sent" });
    for (const closesOn of [null, "2025-08-01", "2026-01-02"]) {
      const opportunity = rows("opportunity", { stage: "proposal", probability: 50, closesOn });
      const { months } = look({ opportunity, proposal, line_item });
      expect(months.map((month) => month.in.possible)).toEqual([5_000, 5_000, 5_000]);
    }
  });

  it("knows what of a proposal is paid, planned and not charged yet", () => {
    const about = { proposalId: "proposal 0" };
    const data = {
      ...income({ ...about, amount: 3_000, paidOn: today }, { ...about, amount: 4_000 }),
      invoice: rows("invoice", { ...about, incomeId: "income 1" }),
      line_item: rows("line_item", { ...work, unitPrice: 5_000, invoiceId: "invoice 0" }),
    };
    expect(billingOf("proposal 0", 12_000, data)).toEqual({
      paid: 3_000,
      planned: 6_000,
      unplanned: 3_000,
    });
  });
});

describe("invoices", () => {
  const item = { quantity: 1, unitPrice: 10_005, taxRate: 20 };
  it("add up the same way as the European standard wants it", () => {
    const items = [item, { quantity: 3, unitPrice: 333, taxRate: 10 }];
    expect(totalOfInvoice(items, { taxCase: "standard", discount: 10 })).toEqual({
      sum: 11_004,
      discount: 1_101,
      net: 9_903,
      taxes: [
        { rate: 20, net: 9_004, tax: 1_801 },
        { rate: 10, net: 899, tax: 90 },
      ],
      tax: 1_891,
      gross: 11_794,
      payable: 11_794,
    });
    // Without tax, all of it is one group.
    expect(totalOfInvoice(items, { taxCase: "reverse_charge", discount: 0 })).toMatchObject({
      taxes: [{ rate: 0, net: 11_004, tax: 0 }],
      gross: 11_004,
    });
  });

  it("find street, postal code and city in what people write", () => {
    const parts = (street: string, postalCode: string, city: string) => ({
      street,
      postalCode,
      city,
    });
    expect(partsOfAddress("Ringstraße 1/12, 1010 Wien")).toEqual(
      parts("Ringstraße 1/12", "1010", "Wien"),
    );
    expect(partsOfAddress("Weg 3\nD-80331 München")).toEqual(parts("Weg 3", "80331", "München"));
    expect(partsOfAddress("Hof 4 6020 Innsbruck")).toEqual(parts("Hof 4", "6020", "Innsbruck"));
    expect(partsOfAddress("Somewhere")).toEqual(parts("Somewhere", "", ""));
  });

  it("take only a bank account that exists", () => {
    expect(isIban("at61 1904 3002 3457 3201")).toBe(true);
    expect(isIban("AT611904300234573201")).toBe(true);
    expect(isIban("AT611904300234573202")).toBe(false);
    expect(isIban("")).toBe(false);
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
    invoiceId: null,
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

  it("name records as links that nobody has to see", () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    const named = [
      { type: "task", id: id(1), title: "Ask @Anna [soon]" },
      { type: "project", id: id(2), title: "Relaunch" },
      { type: "task", id: id(3), title: "Relaunch" },
      { type: "task", id: id(4), title: "Relaunch Vienna" },
    ];
    const written =
      "@Relaunch, @Relaunch and @Relaunch Vienna, not @Relaunches: @Ask @Anna [soon]!";
    const text = fromFieldText(written, named);
    expect(text).toContain(`[Relaunch](unite:project/${id(2)}), [Relaunch](unite:task/${id(3)})`);
    expect(text).toContain(`[Relaunch Vienna](unite:task/${id(4)}), not @Relaunches`);
    expect(toFieldText(text)).toBe(written);
    expect(inWords(text)).toBe(
      "Relaunch, Relaunch and Relaunch Vienna, not @Relaunches: Ask @Anna [soon]!",
    );
    // The title of a task calls nobody.
    expect(mentionsIn(text, [actor("Anna")])).toEqual([]);
    expect(mentionsIn(`${text} @Anna`, [actor("Anna")])).toEqual([
      { actorId: "Anna", name: "Anna" },
    ]);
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
