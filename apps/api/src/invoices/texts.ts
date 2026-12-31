import {
  type EntityDataByType,
  FIRST_VERSION,
  type IssuedInvoice,
  type TaxCase,
} from "@unite/contracts";
import type { PrintedProposal } from "../sync/printed-proposal.js";

export type Invoice = EntityDataByType["invoice"];
/** An invoice with all that it says, whether it is issued or only shown the way it will be. */
export interface PrintedInvoice {
  invoice: Invoice;
  content: IssuedInvoice;
}
export type Language = Invoice["language"];

const german = {
  invoice: "Rechnung",
  advance: "Anzahlungsrechnung",
  cancellation: "Stornorechnung",
  draft: "ENTWURF",
  number: "Rechnungsnummer",
  date: "Rechnungsdatum",
  served: "Leistungsdatum",
  period: "Leistungszeitraum",
  due: "Zahlbar bis",
  reference: "Ihre Referenz",
  vatId: "Ihre UID",
  cancels: "Storniert Rechnung",
  of: "vom",
  position: "Pos.",
  description: "Beschreibung",
  quantity: "Menge",
  price: "Einzelpreis",
  taxRate: "USt",
  amount: "Betrag",
  sum: "Summe",
  discount: "Rabatt",
  net: "Nettobetrag",
  tax: "USt",
  on: "auf",
  gross: "Gesamtbetrag",
  advanceOf: "Anzahlung",
  included: "darin USt",
  payable: "Zu zahlen",
  pay: "Bitte überweisen Sie den Betrag bis {date} auf unser Konto und geben Sie die Rechnungsnummer an.",
  scan: "Mit der App Ihrer Bank scannen",
  purpose: "Verwendungszweck",
  account: "IBAN",
  taxNumber: "Steuernummer",
  page: "Seite {page} von {pages}",
  person: "z. H.",
  proposal: "Angebot",
  version: "Version",
  proposalNumber: "Angebotsnummer",
  proposalDate: "Datum",
  validUntil: "Gültig bis",
  atMost: "höchstens {n}",
  once: "Einmalig",
  monthly: "Monatlich",
  quarterly: "Vierteljährlich",
  yearly: "Jährlich",
};
const english: typeof german = {
  invoice: "Invoice",
  advance: "Advance invoice",
  cancellation: "Cancellation invoice",
  draft: "DRAFT",
  number: "Invoice number",
  date: "Invoice date",
  served: "Date of supply",
  period: "Period of supply",
  due: "Due on",
  reference: "Your reference",
  vatId: "Your VAT number",
  cancels: "Cancels invoice",
  of: "of",
  position: "No.",
  description: "Description",
  quantity: "Quantity",
  price: "Unit price",
  taxRate: "VAT",
  amount: "Amount",
  sum: "Subtotal",
  discount: "Discount",
  net: "Net amount",
  tax: "VAT",
  on: "on",
  gross: "Total",
  advanceOf: "Advance payment",
  included: "including VAT",
  payable: "Amount due",
  pay: "Please transfer the amount by {date} and mention the invoice number.",
  scan: "Scan with the app of your bank",
  purpose: "Payment reference",
  account: "IBAN",
  taxNumber: "Tax number",
  page: "Page {page} of {pages}",
  person: "Attn.",
  proposal: "Proposal",
  version: "Version",
  proposalNumber: "Proposal number",
  proposalDate: "Date",
  validUntil: "Valid until",
  atMost: "at most {n}",
  once: "Once",
  monthly: "Every month",
  quarterly: "Every quarter",
  yearly: "Every year",
};
export const wordsIn = (language: Language) => (language === "de" ? german : english);

/** Why there is no tax. The law wants it on the invoice, in Austria with these words or ones like them. */
export function taxNote(taxCase: TaxCase, language: Language, country: string): string {
  if (taxCase === "standard") return "";
  const [de, en, paragraph] = {
    reverse_charge: [
      "Steuerschuldnerschaft des Leistungsempfängers: Die Steuerschuld geht auf den Leistungsempfänger über (Reverse Charge)",
      "Reverse charge: the recipient of the supply is liable for the VAT",
      "§ 19 UStG",
    ],
    intra_community: [
      "Steuerfreie innergemeinschaftliche Lieferung",
      "VAT-exempt intra-Community supply of goods",
      "Art. 6 Abs. 1 UStG",
    ],
    export: ["Steuerfreie Ausfuhrlieferung", "VAT-exempt export of goods", "§ 7 UStG"],
    outside: [
      "Nicht steuerbar: Der Ort der Leistung liegt außerhalb der EU",
      "Outside the scope of EU VAT: the place of supply is outside the EU",
      "§ 3a UStG",
    ],
    small_business: [
      "Umsatzsteuerfrei aufgrund der Kleinunternehmerregelung",
      "VAT-exempt under the small business scheme",
      "§ 6 Abs. 1 Z 27 UStG",
    ],
  }[taxCase];
  // Elsewhere, the paragraphs are others.
  return `${language === "de" ? de : en}${country === "AT" ? ` (${paragraph})` : ""}`;
}

export const titleOf = ({ invoice }: PrintedInvoice): string => {
  const words = wordsIn(invoice.language);
  return [words[invoice.kind], invoice.number].filter(Boolean).join(" ");
};

/** Its version only once there is another one, or it would be a riddle. */
export const titleOfProposal = ({
  proposal,
  language,
}: Pick<PrintedProposal, "proposal" | "language">): string => {
  const words = wordsIn(language);
  return [
    [words.proposal, proposal.number].filter(Boolean).join(" "),
    proposal.version !== FIRST_VERSION && `${words.version} ${proposal.version}`,
  ]
    .filter(Boolean)
    .join(", ");
};

const locales = { de: "de-AT", en: "en-GB" };
export const dayIn = (language: Language, day: string) =>
  new Intl.DateTimeFormat(locales[language], {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(day));
export const moneyIn = (language: Language, cents: number, currency: string) =>
  new Intl.NumberFormat(language === "de" ? "de-DE" : "en-GB", { style: "currency", currency })
    .format(cents / 100)
    // Fonts often have no narrow space.
    .replace(/\s/g, "\u00a0");
export const amountIn = (language: Language, cents: number) =>
  new Intl.NumberFormat(language === "de" ? "de-DE" : "en-GB", {
    minimumFractionDigits: 2,
  }).format(cents / 100);
