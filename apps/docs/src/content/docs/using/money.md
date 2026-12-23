---

title: Proposals, payments and liquidity
description: From an opportunity to a proposal, to money in the bank, to what is left in ten weeks.
---

## From lead to payment

1. An **opportunity** goes through its stages, from `lead` to `won` or `lost`. It has an amount and a
   probability. To lose one, say why.
2. A **proposal** has line items with a quantity, a price and a tax rate, and a text. unite adds them up.
   What you charge again and again has a rhythm, such as `monthly`.
3. **Payments** say when money comes in or goes out, and whether it already has.
4. The **forecast** shows how much will be in the bank.

## Opportunities

- **Next step** is the earliest open task about an opportunity. The list and the board show it, and mark every open opportunity that
  has none. As soon as the last task is done, it is marked.
- **Where it stands** is a short text that is overwritten each time. The history keeps what it said before.
- **Who has a say** lists the people at the customer: who speaks for you (`champion`), who signs (`decider`), who is
  against it (`blocker`) and who will work with it (`user`). One person can be several of these.
- **Won?** unite offers to start the project, with the company, the contact and the person responsible. From then on, each
  leads to the other.

## Good to know

- **Settings** hold the currency, the tax rate of new line items, and the next proposal number.
- **Proposals** get their number from the server, one after the other. One made offline has no number until
  the device is connected. Numbers of deleted proposals are not used again. A discount is taken off all line
  items before tax.
- **What is charged every month,** quarter or year has a total of its own, below what is charged once. The two are never added up,
  because nobody knows for how long it goes on.
- **At most** is for what is charged by what is really used: 50 € per interview, 60 expected, at most 100. The total
  counts what is expected. You find it behind the button at the end of a line item.
- **Payments** need no proposal. Money such as a grant is a payment with the category `funding`. If an amount
  is paid in parts, each part is a payment of its own. Agents see how much of a proposal is paid, planned and
  still without a payment.
- **Recurring payments** are one record for all their dates. If one date turns out differently, add a payment
  for that date only, with the pencil next to it. The forecast then counts it instead, and an amount of 0 skips
  the date. _Paid as planned_ settles the next one.

## How the forecast is calculated

_Liquidity_ shows the balance at the end of each week, 13 weeks ahead, and marks the lowest one.

- It starts with the newest bank balance you entered, and adds what was paid since that day.
- What is overdue counts as if it came in the first week.
- Every amount is weighted with its probability: 1,000 € at 50 % count as 500 €.
- Recurring payments count on each of their dates. A payment for one of these dates takes its place.

Enter the real balance now and then. Everything before that day no longer matters.

All amounts have one currency, which is in the settings.
