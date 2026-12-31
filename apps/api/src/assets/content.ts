import {
  type Buyer as BuyerData,
  type EntityDataByType,
  FIRST_VERSION,
  type IssuedInvoice,
  type PaymentRhythm,
  paymentRhythms,
  totalOfInvoice,
} from "@unite/contracts";
import type { Buyer, InvoiceContent, Item, ProposalContent, Seller } from "@unite/kit";
import { amountIn, type PrintedInvoice, taxNote } from "../invoices/texts.js";
import type { PrintedProposal } from "../sync/printed-proposal.js";

/* What a template gets to know, out of what is in unite: everything worked out, and nothing left to add up. */

type Language = "de" | "en";

/** An address the way it is written on a letter. Abroad, the country is its last line. */
export function linesOf(address: string, country: string, from: string, language: Language) {
  const lines = address
    .split(/\n|,(?=\s*(?:[A-Z]{1,2}-)?\d{4,5}\s)/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length || country === from) return lines;
  const name = new Intl.DisplayNames([language], { type: "region" }).of(country);
  return name ? [...lines, name.toUpperCase()] : lines;
}

type Settings = Pick<EntityDataByType["settings"], "logoId" | "color">;
export const sellerOf = (
  seller: IssuedInvoice["seller"],
  { logoId, color }: Settings,
  language: Language,
): Seller => ({
  ...seller,
  address: linesOf(seller.address, seller.country, seller.country, language),
  logo: logoId ?? "",
  color,
});
export const buyerFor = (buyer: BuyerData, from: string, language: Language): Buyer => ({
  ...buyer,
  address: linesOf(buyer.address, buyer.country, from, language),
});

/** What the apps of banks read, so that nobody has to type (EPC069-12). */
function paymentCodeOf({ seller, payable, currency }: IssuedInvoice, number: string) {
  if (payable <= 0 || !seller.iban || !number || currency !== "EUR") return "";
  const amount = `EUR${(payable / 100).toFixed(2)}`;
  const { bic, name, iban } = seller;
  return ["BCD", "002", "1", "SCT", bic, name.slice(0, 70), iban, amount, "", "", number].join(
    "\n",
  );
}

export function invoiceContentOf({ invoice, content }: PrintedInvoice): InvoiceContent {
  const { language, taxCase } = invoice;
  const number = invoice.number ?? "";
  return {
    kind: invoice.kind,
    number,
    isDraft: !invoice.number,
    subject: invoice.title,
    issuedOn: invoice.issuedOn ?? "",
    dueOn: invoice.dueOn ?? "",
    servedFrom: invoice.servedFrom ?? "",
    servedUntil: invoice.servedUntil ?? "",
    reference: invoice.reference,
    text: invoice.text,
    footer: content.footer,
    buyer: buyerFor(content.buyer, content.seller.country, language),
    currency: content.currency,
    items: content.items.map((item) => ({ ...item, rhythm: null, maxQuantity: null })),
    hasTax: taxCase === "standard",
    taxNote: taxNote(taxCase, language, content.seller.country),
    advances: content.advances,
    payable: content.payable,
    cancels: content.cancels,
    paymentCode: paymentCodeOf(content, number),
    discount: content.discount,
    discountPercent: invoice.discount,
    net: content.net,
    taxes: content.taxes,
    gross: content.gross,
  };
}

/** What is charged once, and what comes again and again. They are never added up: nobody knows for how long. */
export function proposalContentOf(printed: PrintedProposal): ProposalContent {
  const { proposal, items, language, seller } = printed;
  const rhythms: (PaymentRhythm | null)[] = [null, ...paymentRhythms];
  return {
    number: proposal.number === null ? "" : String(proposal.number),
    version: proposal.version,
    isFirstVersion: proposal.version === FIRST_VERSION,
    title: proposal.title,
    day: printed.day,
    validUntil: proposal.validUntil ?? "",
    buyer: buyerFor(printed.buyer, seller.country, language),
    currency: printed.currency,
    groups: rhythms.flatMap((rhythm) => {
      const inside = items.filter((item) => item.rhythm === rhythm);
      if (!inside.length) return [];
      const { discount, net, taxes, gross } = totalOfInvoice(inside, {
        taxCase: "standard",
        discount: proposal.discount,
      });
      return [
        {
          rhythm: rhythm ?? ("once" as const),
          items: inside.map(
            ({ title, description, quantity, unit, unitPrice, taxRate, maxQuantity }): Item => ({
              title,
              description,
              quantity,
              unit,
              unitPrice,
              taxRate,
              net: Math.round(quantity * unitPrice),
              rhythm,
              maxQuantity,
            }),
          ),
          discount,
          discountPercent: proposal.discount,
          net,
          taxes,
          gross,
        },
      ];
    }),
    hasTax: items.some(({ taxRate }) => taxRate > 0),
    taxNote: printed.isSmallBusiness ? taxNote("small_business", language, seller.country) : "",
  };
}

/** Only letters and digits: a space or a dot more or less says the same. */
const plain = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();

/** What the law wants on an invoice (§ 11 UStG) and cannot be read on the pages. */
export function missingOn({ invoice, content }: PrintedInvoice, words: string): string[] {
  const text = plain(words);
  const { language } = invoice;
  const { seller, buyer } = content;
  const amount = (cents: number) => amountIn(language, cents);
  const day = (value: string | null) => value && [value.slice(8, 10), value.slice(0, 4)];
  const needed: [string, string | null | undefined][] = [
    ["the name of the seller", seller.name],
    [
      "the address of the seller",
      linesOf(seller.address, seller.country, seller.country, language)[0],
    ],
    ["the VAT number of the seller", seller.vatId || seller.taxNumber],
    ["the name of the buyer", buyer.name],
    ["the address of the buyer", linesOf(buyer.address, buyer.country, buyer.country, language)[0]],
    ["the VAT number of the buyer", buyer.vatId],
    ["the number of the invoice", invoice.number],
    ["the net amount", amount(content.net)],
    ["the total", amount(content.gross)],
    ["the reason why there is no tax", taxNote(invoice.taxCase, language, seller.country)],
    ["the number of the cancelled invoice", content.cancels?.number],
    ...content.taxes
      .filter(({ tax }) => tax)
      .map(({ tax }): [string, string] => ["the tax", amount(tax)]),
    ...content.items.map(({ title }): [string, string] => [`the line item "${title}"`, title]),
  ];
  const missing = needed.filter(([, value]) => value && !text.includes(plain(value)));
  // Days can be written in many ways, but never without these.
  const days: [string, string | null][] = [
    ["the date of the invoice", invoice.issuedOn],
    ["the date of supply", invoice.kind === "advance" ? null : invoice.servedFrom],
  ];
  const absent = days.filter(([, value]) => {
    const parts = day(value);
    return parts && !parts.every((part) => text.includes(String(part)));
  });
  return [...missing, ...absent].map(([name]) => name);
}
