import { partsOfAddress, type TaxCase } from "@unite/contracts";
import { type PrintedInvoice, taxNote, wordsIn } from "./texts.js";

/*
 * An invoice for programs, as the European standard EN 16931 describes it, in the syntax of UN/CEFACT (CII). Together with
 * the PDF around it, that is a ZUGFeRD or Factur-X invoice. The order of the elements is fixed.
 */

const TYPES = { invoice: "380", advance: "386", cancellation: "384" } as const;

/** The letters of the standard for each case, and its code for the reason why there is no tax. */
const CATEGORIES: Record<TaxCase, [string, string?]> = {
  standard: ["S"],
  reverse_charge: ["AE", "VATEX-EU-AE"],
  intra_community: ["K", "VATEX-EU-IC"],
  export: ["G", "VATEX-EU-G"],
  outside: ["O", "VATEX-EU-O"],
  small_business: ["E"],
};

/** What people write, as the codes of UN/ECE. Everything else is a piece of something. */
const UNITS: [RegExp, string][] = [
  [/^(h|std\.?|stunden?|hours?|hrs?)$/i, "HUR"],
  [/^(d|tage?|pt|personentage?|days?)$/i, "DAY"],
  [/^(wochen?|weeks?)$/i, "WEE"],
  [/^(monate?|months?|mon\.?)$/i, "MON"],
  [/^(jahre?|years?)$/i, "ANN"],
  [/^(pauschale?|flat|lump sum)$/i, "LS"],
  [/^(km)$/i, "KMT"],
  [/^(m|meter)$/i, "MTR"],
  [/^(m²|m2|qm)$/i, "MTK"],
  [/^(kg)$/i, "KGM"],
  [/^(l|liter)$/i, "LTR"],
];
const unitCode = (unit: string) => UNITS.find(([name]) => name.test(unit.trim()))?.[1] ?? "C62";

/** Also without the letters that XML does not know at all, such as those a scanner may leave behind. */
export const escapeXml = (text: string) =>
  text
    .replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);
type Child = string | false | null | undefined;
/** An element. Without anything in it, there is none. */
function el(name: string, content: string | Child[], attributes: Record<string, string> = {}) {
  const inside = Array.isArray(content)
    ? content.filter(Boolean).join("")
    : escapeXml(content.trim());
  if (!inside) return "";
  const given = Object.entries(attributes).map(([key, value]) => ` ${key}="${escapeXml(value)}"`);
  return `<${name}${given.join("")}>${inside}</${name}>`;
}

const money = (cents: number) => (cents / 100).toFixed(2);
const decimal = (value: number) => String(Number(value.toFixed(6)));
const date = (day: string, prefix = "udt") =>
  el(`${prefix}:DateTimeString`, day.replaceAll("-", ""), { format: "102" });

export function toXml(printed: PrintedInvoice): string {
  const { invoice, content } = printed;
  const { seller, buyer, currency } = content;
  const { taxCase, language } = invoice;
  const [category, code] = CATEGORIES[taxCase];
  const reason = taxNote(taxCase, language, seller.country);
  const isOutside = category === "O";
  const rate = (value: number) => !isOutside && el("ram:RateApplicablePercent", decimal(value));

  const address = (party: { address: string; country: string }) => {
    const { street, postalCode, city } = partsOfAddress(party.address);
    return el("ram:PostalTradeAddress", [
      el("ram:PostcodeCode", postalCode),
      el("ram:LineOne", street),
      el("ram:CityName", city),
      el("ram:CountryID", party.country),
    ]);
  };
  const email = (address: string) =>
    el("ram:URIUniversalCommunication", [el("ram:URIID", address, { schemeID: "EM" })]);
  const registration = (id: string, schemeID: "VA" | "FC") =>
    el("ram:SpecifiedTaxRegistration", [el("ram:ID", id, { schemeID })]);

  const lines = content.items.map((item, index) =>
    el("ram:IncludedSupplyChainTradeLineItem", [
      el("ram:AssociatedDocumentLineDocument", [el("ram:LineID", String(index + 1))]),
      el("ram:SpecifiedTradeProduct", [
        el("ram:Name", item.title),
        el("ram:Description", item.description),
      ]),
      el("ram:SpecifiedLineTradeAgreement", [
        el("ram:NetPriceProductTradePrice", [el("ram:ChargeAmount", money(item.unitPrice))]),
      ]),
      el("ram:SpecifiedLineTradeDelivery", [
        el("ram:BilledQuantity", decimal(item.quantity), { unitCode: unitCode(item.unit) }),
      ]),
      el("ram:SpecifiedLineTradeSettlement", [
        el("ram:ApplicableTradeTax", [
          el("ram:TypeCode", "VAT"),
          el("ram:CategoryCode", category),
          rate(item.taxRate),
        ]),
        el("ram:SpecifiedTradeSettlementLineMonetarySummation", [
          el("ram:LineTotalAmount", money(item.net)),
        ]),
      ]),
    ]),
  );

  const { servedFrom, servedUntil } = invoice;
  const isPeriod = servedFrom && servedUntil && servedUntil !== servedFrom;
  const sums = new Map<number, number>();
  for (const { taxRate, net } of content.items) {
    sums.set(taxRate, (sums.get(taxRate) ?? 0) + net);
  }
  const words = wordsIn(language);
  const allowances =
    content.discount !== 0 &&
    content.taxes.map((tax) =>
      el("ram:SpecifiedTradeAllowanceCharge", [
        el("ram:ChargeIndicator", [el("udt:Indicator", "false")]),
        el("ram:CalculationPercent", decimal(invoice.discount)),
        el("ram:BasisAmount", money(sums.get(tax.rate) ?? 0)),
        el("ram:ActualAmount", money((sums.get(tax.rate) ?? 0) - tax.net)),
        el("ram:ReasonCode", "95"),
        el("ram:Reason", words.discount),
        el("ram:CategoryTradeTax", [
          el("ram:TypeCode", "VAT"),
          el("ram:CategoryCode", category),
          rate(tax.rate),
        ]),
      ]),
    );
  const taxes = content.taxes.map((tax) =>
    el("ram:ApplicableTradeTax", [
      el("ram:CalculatedAmount", money(tax.tax)),
      el("ram:TypeCode", "VAT"),
      el("ram:ExemptionReason", reason),
      el("ram:BasisAmount", money(tax.net)),
      el("ram:CategoryCode", category),
      el("ram:ExemptionReasonCode", code ?? ""),
      rate(tax.rate),
    ]),
  );
  const earlier = [...content.advances, ...(content.cancels ? [content.cancels] : [])].map(
    ({ number, issuedOn }) =>
      el("ram:InvoiceReferencedDocument", [
        el("ram:IssuerAssignedID", number),
        el("ram:FormattedIssueDateTime", [date(issuedOn, "qdt")]),
      ]),
  );
  const prepaid = content.gross - content.payable;

  const root = el(
    "rsm:CrossIndustryInvoice",
    [
      el("rsm:ExchangedDocumentContext", [
        el("ram:GuidelineSpecifiedDocumentContextParameter", [
          el("ram:ID", "urn:cen.eu:en16931:2017"),
        ]),
      ]),
      el("rsm:ExchangedDocument", [
        el("ram:ID", invoice.number ?? ""),
        el("ram:TypeCode", TYPES[invoice.kind]),
        el("ram:IssueDateTime", [date(invoice.issuedOn ?? "")]),
        ...[invoice.title, invoice.text, reason, content.footer].map((note) =>
          el("ram:IncludedNote", [el("ram:Content", note)]),
        ),
      ]),
      el("rsm:SupplyChainTradeTransaction", [
        ...lines,
        el("ram:ApplicableHeaderTradeAgreement", [
          el("ram:SellerTradeParty", [
            // Where the standard allows no VAT number, this says who it is.
            isOutside && el("ram:ID", seller.vatId || seller.taxNumber),
            el("ram:Name", seller.name),
            el("ram:SpecifiedLegalOrganization", [el("ram:ID", seller.registerNumber)]),
            address(seller),
            email(seller.email),
            !isOutside && registration(seller.vatId, "VA"),
            registration(seller.taxNumber, "FC"),
          ]),
          el("ram:BuyerTradeParty", [
            el("ram:Name", buyer.name),
            el("ram:DefinedTradeContact", [el("ram:PersonName", buyer.person)]),
            address(buyer),
            email(buyer.email),
            !isOutside && registration(buyer.vatId, "VA"),
          ]),
          el("ram:BuyerOrderReferencedDocument", [el("ram:IssuerAssignedID", invoice.reference)]),
        ]),
        `<ram:ApplicableHeaderTradeDelivery>${[
          category === "K" &&
            el("ram:ShipToTradeParty", [
              el("ram:PostalTradeAddress", [el("ram:CountryID", buyer.country)]),
            ]),
          servedFrom &&
            el("ram:ActualDeliverySupplyChainEvent", [
              el("ram:OccurrenceDateTime", [date(servedUntil ?? servedFrom)]),
            ]),
        ]
          .filter(Boolean)
          .join("")}</ram:ApplicableHeaderTradeDelivery>`,
        el("ram:ApplicableHeaderTradeSettlement", [
          el("ram:PaymentReference", invoice.number ?? ""),
          el("ram:InvoiceCurrencyCode", currency),
          el("ram:SpecifiedTradeSettlementPaymentMeans", [
            el("ram:TypeCode", "58"),
            el("ram:PayeePartyCreditorFinancialAccount", [el("ram:IBANID", seller.iban)]),
            el("ram:PayeeSpecifiedCreditorFinancialInstitution", [el("ram:BICID", seller.bic)]),
          ]),
          ...taxes,
          isPeriod &&
            el("ram:BillingSpecifiedPeriod", [
              el("ram:StartDateTime", [date(servedFrom)]),
              el("ram:EndDateTime", [date(servedUntil)]),
            ]),
          ...(allowances || []),
          el("ram:SpecifiedTradePaymentTerms", [
            el("ram:DueDateDateTime", [date(invoice.dueOn ?? "")]),
          ]),
          el("ram:SpecifiedTradeSettlementHeaderMonetarySummation", [
            el("ram:LineTotalAmount", money(content.net + content.discount)),
            content.discount !== 0 && el("ram:AllowanceTotalAmount", money(content.discount)),
            el("ram:TaxBasisTotalAmount", money(content.net)),
            el("ram:TaxTotalAmount", money(content.tax), { currencyID: currency }),
            el("ram:GrandTotalAmount", money(content.gross)),
            prepaid !== 0 && el("ram:TotalPrepaidAmount", money(prepaid)),
            el("ram:DuePayableAmount", money(content.payable)),
          ]),
          ...earlier,
        ]),
      ]),
    ],
    {
      "xmlns:rsm": "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100",
      "xmlns:qdt": "urn:un:unece:uncefact:data:standard:QualifiedDataType:100",
      "xmlns:ram":
        "urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100",
      "xmlns:udt": "urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100",
    },
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n${root}`;
}
