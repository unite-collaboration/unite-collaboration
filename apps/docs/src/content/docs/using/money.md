---

title: Proposals, payments and liquidity
description: From an opportunity to a proposal, to money in the bank, to what is left in ten weeks.
---

## From lead to payment

1. An **opportunity** goes through its stages, from `lead` to `won` or `lost`. It has an amount and a
   probability.
2. A **proposal** has line items with a quantity, a price and a tax rate, and a text. unite adds them up.
3. **Payments** say when money comes in or goes out, and whether it already has.
4. The **forecast** shows how much will be in the bank.

## Good to know

- **Settings** hold the currency, the tax rate of new line items, and the next proposal number.
- **Proposals** get their number from the server, one after the other. One made offline has no number until
  the device is connected. Numbers of deleted proposals are not used again. A discount is taken off all line
  items before tax.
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
