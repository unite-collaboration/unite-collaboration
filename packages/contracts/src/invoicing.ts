import type { EntityDataByType, IssuedInvoice, TaxCase } from "./entities.js";
import { addDays } from "./money.js";

type Invoice = EntityDataByType["invoice"];
type LineItem = EntityDataByType["line_item"];
type Settings = EntityDataByType["settings"];
type Company = EntityDataByType["company"];
type Contact = EntityDataByType["contact"];

export interface TaxLine {
  /** In percent. */
  rate: number;
  net: number;
  tax: number;
}

/** What has been charged in advance and is deducted now. */
export type Advance = IssuedInvoice["advances"][number];

export interface InvoiceTotal {
  /** What the line items add up to. */
  sum: number;
  discount: number;
  net: number;
  taxes: TaxLine[];
  tax: number;
  gross: number;
  /** What is left to pay once the advances are deducted. */
  payable: number;
}

/**
 * What an invoice adds up to, in cents. Every line is rounded, and the tax once per rate, the way the European
 * standard for electronic invoices (EN 16931) wants it.
 */
export function totalOfInvoice(
  items: readonly Pick<LineItem, "quantity" | "unitPrice" | "taxRate">[],
  { taxCase, discount: percent }: Pick<Invoice, "taxCase" | "discount">,
  advances: readonly Pick<Advance, "gross">[] = [],
): InvoiceTotal {
  const sums = new Map<number, number>();
  for (const { quantity, unitPrice, taxRate } of items) {
    const rate = taxCase === "standard" ? taxRate : 0;
    sums.set(rate, (sums.get(rate) ?? 0) + Math.round(quantity * unitPrice));
  }
  const taxes = [...sums]
    .toSorted(([a], [b]) => b - a)
    .map(([rate, full]) => {
      const net = full - Math.round((full * percent) / 100);
      return { rate, net, tax: Math.round((net * rate) / 100) };
    });
  const add = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const sum = add([...sums.values()]);
  const net = add(taxes.map((each) => each.net));
  const tax = add(taxes.map((each) => each.tax));
  const gross = net + tax;
  const payable = gross - add(advances.map((each) => each.gross));
  return { sum, discount: sum - net, net, taxes, tax, gross, payable };
}

/** What is still to come for an issued invoice. Once it is paid or cancelled, nobody waits any more. */
export const openOf = ({ status, issued, payments }: Invoice): number =>
  status === "issued" && issued ? issued.payable - receivedOf(payments) : 0;

export const receivedOf = (payments: Invoice["payments"]): number =>
  payments.reduce((sum, { amount }) => sum + amount, 0);

/** Whether the money should have been there by now. */
export const isInvoiceLate = (invoice: Invoice, today: string): boolean =>
  invoice.dueOn !== null && invoice.dueOn < today && openOf(invoice) > 0;

/** What is deducted for an advance invoice. */
export const advanceOf = ({ number, issuedOn, issued }: Invoice): Advance | undefined =>
  number && issuedOn && issued
    ? { number, issuedOn, net: issued.net, taxes: issued.taxes, gross: issued.gross }
    : undefined;

/** An address as people write it, in the parts that an electronic invoice has. */
export function partsOfAddress(address: string) {
  const text = address.trim().replace(/\s*\n\s*/g, ", ");
  const [, street, postalCode, city] =
    /^(.*?),?\s*\b(?:[A-Z]{1,2}-)?(\d{4,5})\s+([^,\d][^,]*)$/.exec(text) ?? [];
  if (!street || !postalCode || !city) return { street: text, postalCode: "", city: "" };
  return { street, postalCode, city: city.trim() };
}

/** The countries where a customer with a VAT number owes the tax, or where goods go without tax. */
const EUROPEAN_UNION =
  "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" ");
export const isInUnion = (country: string) => EUROPEAN_UNION.includes(country);

/** Written without spaces, dots and the like. */
export const cleanVatId = (vatId: string) => vatId.replace(/[\s.\-/]/g, "").toUpperCase();
const isVatId = (vatId: string) => /^[A-Z]{2}[A-Z0-9+*]{2,13}$/.test(cleanVatId(vatId));

/** Above this total, the VAT number of the customer has to be on an invoice. In cents. */
const LARGE_AMOUNT = 1_000_000;

/** Who gets an invoice. */
export function buyerOf(company: Company | undefined, contact: Contact | undefined) {
  if (company) {
    const { name, address, country, vatId } = company;
    const email = company.email || (contact?.email ?? "");
    return { name, address, country, vatId, email, person: contact?.name ?? "", isCompany: true };
  }
  if (!contact) return undefined;
  const { name, address, country, vatId, email } = contact;
  return { name, address, country, vatId, email, person: "", isCompany: vatId !== "" };
}
export type Buyer = NonNullable<ReturnType<typeof buyerOf>>;

/** What an invoice usually is for this customer. Whoever writes it can choose otherwise. */
export function usualTaxCase(settings: Settings, buyer: Buyer | undefined): TaxCase {
  if (settings.smallBusiness) return "small_business";
  if (!buyer?.isCompany || buyer.country === settings.companyCountry) return "standard";
  return isInUnion(buyer.country) ? "reverse_charge" : "outside";
}

/** Where something is missing before an invoice can be issued. */
export interface Gap {
  at: "settings" | "buyer" | "invoice" | "items";
  field: string;
  /** For agents, and for whoever sends it past the app. The app says it in its own words. */
  message: string;
}

/** A proposal or an invoice the way the customer gets it: its name as a file, and every page as WebP in Base64. */
export interface PdfPages {
  name: string;
  pages: string[];
}

/** A version of a proposal the customer has got, and the day it was sent. */
export interface SentVersion {
  /** Tells them apart: people may give two of them the same version. */
  sequence: number;
  version: string;
  on: string;
}

export interface InvoiceParts {
  invoice: Pick<Invoice, "taxCase" | "servedFrom" | "servedUntil" | "discount" | "kind">;
  items: readonly LineItem[];
  settings: Settings;
  buyer: Buyer | undefined;
  advances?: readonly Advance[];
}

/**
 * What the law wants on an invoice and is not there yet (§ 11 UStG), and what an electronic one needs besides. The
 * app shows it, and the server refuses to issue the invoice without it.
 */
export function gapsOf({ invoice, items, settings, buyer, advances = [] }: InvoiceParts): Gap[] {
  const gaps: Gap[] = [];
  const need = (isThere: unknown, at: Gap["at"], field: string, message: string) => {
    if (!isThere) gaps.push({ at, field, message });
  };
  const { taxCase, servedFrom, servedUntil } = invoice;
  const total = totalOfInvoice(items, invoice, advances);
  const isExempt = taxCase === "small_business";

  need(settings.companyName, "settings", "companyName", "The settings have no companyName");
  need(
    settings.companyAddress,
    "settings",
    "companyAddress",
    "The settings have no companyAddress",
  );
  if (isExempt) {
    const hasNumber = settings.taxNumber || isVatId(settings.vatId);
    need(hasNumber, "settings", "taxNumber", "The settings have neither a taxNumber nor a vatId");
  } else need(isVatId(settings.vatId), "settings", "vatId", "The settings have no valid vatId");
  need(settings.iban, "settings", "iban", "The settings have no iban");
  need(settings.currency === "EUR", "settings", "currency", "Invoices can only be in EUR");

  need(buyer, "buyer", "companyId", "Say who gets it: give a companyId or a contactId");
  if (buyer) {
    need(buyer.address, "buyer", "address", `${buyer.name} has no address`);
    const isShifted = taxCase === "reverse_charge" || taxCase === "intra_community";
    const isLarge = buyer.isCompany && taxCase === "standard" && total.gross > LARGE_AMOUNT;
    if (isShifted || isLarge) {
      const why = isLarge ? "above 10,000 euros" : `with the tax case ${taxCase}`;
      need(isVatId(buyer.vatId), "buyer", "vatId", `${buyer.name} needs a valid vatId ${why}`);
    }
    if (taxCase === "intra_community") {
      const isElsewhere = isInUnion(buyer.country) && buyer.country !== settings.companyCountry;
      need(isElsewhere, "buyer", "country", "intra_community is for customers elsewhere in the EU");
    }
    if (taxCase === "export" || taxCase === "outside") {
      need(
        !isInUnion(buyer.country),
        "buyer",
        "country",
        `${taxCase} is for customers outside the EU`,
      );
    }
  }

  // An advance is paid before anything is done.
  if (invoice.kind !== "advance") {
    need(servedFrom, "invoice", "servedFrom", "Say when it was done or delivered: give servedFrom");
  }
  const isInOrder = !servedFrom || !servedUntil || servedUntil >= servedFrom;
  need(isInOrder, "invoice", "servedUntil", "servedUntil is before servedFrom");

  need(items.length, "items", "items", "It has no line items");
  if (taxCase === "standard") {
    const hasRates = items.every(({ taxRate }) => taxRate > 0);
    need(hasRates, "items", "taxRate", "A line item without tax needs another taxCase");
  }
  if (items.length) {
    need(total.gross > 0, "items", "unitPrice", "It adds up to nothing");
    need(
      items.every(({ unitPrice }) => unitPrice >= 0),
      "items",
      "unitPrice",
      "A price is negative",
    );
    need(total.payable >= 0, "items", "advances", "More was paid in advance than it adds up to");
  }
  return gaps;
}

/** All that an invoice says besides its own fields, as it is right now. */
export function contentOfInvoice({
  invoice,
  items,
  settings,
  buyer,
  advances = [],
}: InvoiceParts): IssuedInvoice {
  const { sum: _, ...total } = totalOfInvoice(items, invoice, advances);
  return {
    seller: {
      name: settings.companyName,
      address: settings.companyAddress,
      country: settings.companyCountry,
      vatId: cleanVatId(settings.vatId),
      email: settings.invoiceEmail,
      taxNumber: settings.taxNumber,
      registerNumber: settings.registerNumber,
      registerCourt: settings.registerCourt,
      iban: settings.iban,
      bic: settings.bic,
      phone: settings.phone,
      website: settings.website,
    },
    buyer: buyer
      ? { ...buyer, vatId: cleanVatId(buyer.vatId) }
      : {
          name: "",
          address: "",
          country: "AT",
          vatId: "",
          email: "",
          person: "",
          isCompany: false,
        },
    currency: settings.currency,
    items: items.map(({ title, description, quantity, unit, unitPrice, taxRate }) => ({
      title,
      description,
      quantity,
      unit,
      unitPrice,
      taxRate: invoice.taxCase === "standard" ? taxRate : 0,
      net: Math.round(quantity * unitPrice),
    })),
    ...total,
    advances: [...advances],
    cancels: null,
    footer: settings.invoiceFooter,
  };
}

/** Avoids "-0", which nobody writes and which is another number to some programs. */
const negative = (value: number) => (value ? -value : 0);

/** The invoice that takes back another one: the same with every amount below zero. */
export function cancellationOf(issued: IssuedInvoice, number: string, issuedOn: string) {
  const taxes = (lines: readonly TaxLine[]) =>
    lines.map(({ rate, net, tax }) => ({ rate, net: negative(net), tax: negative(tax) }));
  return {
    ...issued,
    items: issued.items.map((item) => ({
      ...item,
      quantity: negative(item.quantity),
      net: negative(item.net),
    })),
    discount: negative(issued.discount),
    net: negative(issued.net),
    taxes: taxes(issued.taxes),
    tax: negative(issued.tax),
    gross: negative(issued.gross),
    advances: issued.advances.map((advance) => ({
      ...advance,
      net: negative(advance.net),
      taxes: taxes(advance.taxes),
      gross: negative(advance.gross),
    })),
    payable: negative(issued.payable),
    cancels: { number, issuedOn },
  } satisfies IssuedInvoice;
}

/** The number of an invoice as people see it, such as 2026-007. */
export const invoiceNumber = (prefix: string, day: string, count: number) =>
  `${prefix.replaceAll("{year}", day.slice(0, 4))}${String(count).padStart(3, "0")}`;

/** Fields that can still be changed once an invoice is issued: none of them is printed. */
export const openAfterIssue: readonly string[] = [
  "status",
  "sentOn",
  "payments",
  "companyId",
  "contactId",
  "projectId",
  "proposalId",
  "incomeId",
  "incomeOn",
  "finalId",
];

export const dueDayOf = (invoice: Pick<Invoice, "dueOn" | "paymentDays">, today: string) =>
  invoice.dueOn ?? addDays(today, invoice.paymentDays);
