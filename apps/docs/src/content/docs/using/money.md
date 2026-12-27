---

title: Proposals, invoices and finance
description: From an opportunity to a proposal, to an invoice that holds up, to whether the income is enough.
---

## From lead to payment

1. An **opportunity** goes through its stages, from `lead` to `won` or `lost`. It has an amount and a
   probability. To lose one, say why.
2. A **proposal** has line items with a quantity, a price and a tax rate, and a text. unite adds them up.
   What you charge again and again has a rhythm, such as `monthly`.
3. An **invoice** charges it, as a PDF with an electronic invoice inside.
4. The **overview** shows whether what comes in is enough for what goes out.

## Opportunities

- **Next step** is the earliest open task about an opportunity. The list and the board show it, and mark every open opportunity that
  has none. As soon as the last task is done, it is marked.
- **Where it stands** is a short text that is overwritten each time. The history keeps what it said before.
- **Who has a say** lists the people at the customer: who speaks for you (`champion`), who signs (`decider`), who is
  against it (`blocker`) and who will work with it (`user`). One person can be several of these.
- **Proposals** are listed on the page of an opportunity, and _New proposal_ makes one that knows the company and the contact.
- **Won?** It counts as fixed income at once. unite offers to plan when it will be paid, and to start the project, with the company, the contact and the person responsible. From then on, each
  leads to the other.
- **The page of a company or a contact** begins with what is going on: projects, open opportunities, proposals, and what has not been
  paid yet. The latest comment and what they said last are there, too, so that one look is enough before a call.

## After a proposal was sent

- **Sent:** unite offers to plan a follow-up. That is a task that waits for an answer and is under _Today_ a week later, or on the last
  day the proposal is valid. It is the next step of the opportunity, too. As long as nobody has planned one, the page of the proposal says so.
- **Changed after that:** as soon as you change the text, the line items, the discount or the day it is valid until, the proposal is _Revised_ and
  goes from version 1.0 to 1.1. It stays 1.1, however much you change, until _Sent again_ says that the customer has it. You can set _Version_ to whatever you like at any time, such as
  2.0. If you take the change back, it is the version that was sent. _PDF_ shows every version you have sent, exactly as it was.
- **Accepted:** the page of the proposal offers what usually comes next: to mark the opportunity as won, to charge a part in advance, to write the invoice,
  and to start the project. What is charged again and again becomes a regular income. Whatever you charged before there was a project
  becomes part of it. If the opportunity still says another amount than the proposal, one click corrects it.

## Good to know

- **Settings** hold the currency, the tax rate of new line items, and the next proposal number.
- **Proposals** get their number from the server, one after the other. One made offline has no number until
  the device is connected. Numbers of deleted proposals are not used again. A discount is taken off all line
  items before tax.
- **What is charged every month,** quarter or year has a total of its own, below what is charged once. The two are never added up,
  because nobody knows for how long it goes on.
- **As a PDF:** _PDF_ at the top of a proposal shows what the customer gets, and saves it: the text, the line items, and a total for what is charged once
  and for each rhythm. It is in German for customers in Austria, Germany, Switzerland and Liechtenstein, otherwise in English. Pictures and files in the text
  are left out.
- **At most** is for what is charged by what is really used: 50 € per interview, 60 expected, at most 100. The total
  counts what is expected. You find it behind the pencil at the end of a line item, with everything else about it.

## Income and expenses

_Income_ and _Expenses_ are one list each, with the same views: what is outstanding, what is done, and what is regular. Expenses also have a
_Forecast_.

- **Income** is every invoice, and what comes in without one, such as a grant or a contract that pays every month.
- **Expenses** are what you pay. Attach the bill to it. That is all there is to it: one record and one file.
- **Once or again and again** is a choice when you add it, _Comes again_, and not another kind of record. If one date turns out
  differently, change only that date with the pencil next to it. An amount of 0 skips it. _Paid as planned_ settles the next one.
- **How likely** an income is can be part of it. A grant at 50 % is potential and not fixed.
- **With Claude** you do not have to type. _Read bills_ makes a task for your Claude with the files you attach: it enters an expense for each,
  with amount, VAT and due date.

### What you will spend, before there is a bill

A **forecast** is an expense nobody has sent a bill for yet: about 200 € for servers every month, or about 4,000 € for consulting in May. Add it under
_Expenses_, _Forecast_. It counts in the overview, striped, until its bill is there.

- **Enter bill** makes the bill an expense of its own, with what it really says and the file. It takes the place of the forecast. Of what
  comes every month, only that month changes, and the other months keep the estimate.
- **Bill is missing** lists every forecast whose day is over and that has no bill yet. An amount of 0 skips a month.
- **Delete the bill** and the forecast counts again.
- **Claude** does the same when it reads bills: it looks for the forecast first.

What you expect to come in needs none of that: open opportunities and proposals count as potential by themselves.

## Invoices

An invoice starts as a draft: from a proposal, from a planned income, or empty. As long as something is missing that has to be on it, its page
says what, and you can fill it in right there. unite looks for what Austrian law asks for (§ 11 UStG):

- name and address of both sides, your VAT number, and that of the customer where it is needed,
- what was done and when, with quantity, price, tax rate and tax,
- a note if there is no VAT, such as reverse charge or a small business.

**Issue invoice** gives it the next number and today's date. From then on it cannot be changed or deleted, and unite keeps it for seven years after the one
it is from. Numbers have no gaps, because only the server gives them. If something was wrong, _Cancel invoice_ in the menu makes a second one that takes it back.

- **The PDF** is behind _PDF_ at the top, also as a preview before you issue it. It can be read by people and programs: the electronic invoice (EN 16931, known as ZUGFeRD or Factur-X) is inside the file. You send it
  yourself and mark it as sent.
- **In advance:** charge 30 or 50 % of a proposal before you begin. The final invoice deducts it, with its tax.
- **In parts:** enter each payment as it arrives. When all of it is there, the invoice is paid.
- **Overdue** invoices are at the top of the list, and offer to write a reminder.
- **Your company, bank account and numbers** are in the settings, under _Company and invoices_. `{year}-` in front of the number starts anew each year.

Customers in another country of the EU usually get an invoice with reverse charge, and unite suggests that. Whoever knows better can choose
otherwise. unite helps you to get it right, but it is no tax adviser: let yours have a look at the first invoice.

## Match the bank statement

Export the statement from your bank as CAMT.053, MT940 or CSV and choose _Match bank statement_ under _Income_. That makes a task for your Claude, with
the file. Claude marks as paid what it can match for certain, by number, amount and name. For everything else it makes a task for you. Doing
it twice changes nothing.

## For your tax adviser

There is no export to click on. Ask your Claude, for example: _Put everything from March together for my tax adviser._ It fetches the PDF of
every invoice and every bill, makes one ZIP of them with a list as CSV, and says which bills are missing.

Bills that arrive by email work the same way: connect your mailbox to Claude as well, and ask it to enter new bills in unite.

## Is it enough?

The _Overview_ compares income and expenses of this year, the next twelve months, or last year. All of it is without VAT, because that is not yours
to keep.

| Word          | What it is                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| **Received**  | Money that has arrived                                                                                         |
| **Fixed**     | Issued invoices, what was won or accepted, and planned income that is certain                                  |
| **Potential** | Open opportunities, proposals nobody has answered, income that is not certain, and drafts nobody has agreed to |
| **Expenses**  | What was paid and what will have to be, with every date of what comes again, and forecasts                     |

- **Over time**, three lines show expenses, fixed income, and income with the potential, added up from month to month. Where the expenses cross the
  income, it is no longer enough. _Per month_ shows each month as bars, and there is a table, too.
- **Potential is weighted:** 10,000 € at 25 % count as 2,500 €. What it would be in full is written next to it. An opportunity and its
  proposal count only once.
- **What has no day yet** counts in the sums but in no month, and the page says how much that is.
- **What was won or accepted** counts as fixed at once, until its invoice or planned income takes its place. The page names what has neither,
  and _Plan the income_ on the page of the opportunity makes one.

There is no bank balance to keep up to date. All amounts have one currency, which is in the settings.
