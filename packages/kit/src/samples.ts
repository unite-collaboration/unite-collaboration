import type { Language } from "./fields.js";
import type {
  Block,
  Buyer,
  Context,
  InvoiceContent,
  Item,
  PersonInfo,
  ProposalContent,
  RecordInfo,
  RecordType,
  Seller,
} from "./source.js";

/*
 * Invented records of every type, with which a template is drawn when it is uploaded and when somebody looks at it. They have
 * everything a record can have, so that nothing breaks for the first time with a real customer.
 */

const id = (number: number) => `00000000-0000-7000-8000-${String(number).padStart(12, "0")}`;

const own = (de: boolean): Seller => ({
  name: "Studio Nordlicht GmbH",
  address: ["Lindengasse 12", "1070 Wien"],
  country: "AT",
  vatId: "ATU12345678",
  email: "hallo@nordlicht.example",
  taxNumber: "",
  registerNumber: "FN 123456a",
  registerCourt: de ? "Handelsgericht Wien" : "Commercial Court of Vienna",
  iban: "AT611904300234573201",
  bic: "BKAUATWW",
  phone: "+43 1 234 56 78",
  website: "nordlicht.example",
  logo: "",
  color: "",
});
const buyer = (): Buyer => ({
  name: "Hafen & Söhne OG",
  person: "Mira Sommer",
  address: ["Uferstraße 48", "4020 Linz"],
  country: "AT",
  vatId: "ATU87654321",
  email: "mira.sommer@hafen.example",
  isCompany: true,
});
const people = (de: boolean): PersonInfo[] => [
  {
    id: id(11),
    name: "Mira Sommer",
    role: de ? "Leitung Marketing" : "Head of marketing",
    email: "mira.sommer@hafen.example",
    phone: "+43 660 123 45 67",
  },
  {
    id: id(12),
    name: "Jonas Falk",
    role: de ? "Produktmanagement" : "Product management",
    email: "jonas.falk@hafen.example",
    phone: "",
  },
  {
    id: id(13),
    name: "Aylin Berger",
    role: "Studio Nordlicht",
    email: "aylin@nordlicht.example",
    phone: "",
  },
];

let count = 100;
const block = (
  type: string,
  text: string,
  props: Record<string, unknown> = {},
  children: Block[] = [],
): Block => ({
  id: String(count++),
  type,
  props,
  content: text
    ? text
        .split(/(\*\*.+?\*\*)/)
        .filter(Boolean)
        .map((part) => ({
          type: "text" as const,
          text: part.replace(/\*\*/g, ""),
          styles: part.startsWith("**") ? { bold: true } : {},
        }))
    : [],
  children,
});

const words = (de: boolean): Block[] => {
  count = 100;
  const h = (text: string, level = 1) => block("heading", text, { level });
  const p = (text: string) => block("paragraph", text);
  const li = (text: string, children: Block[] = []) => block("bulletListItem", text, {}, children);
  const no = (text: string) => block("numberedListItem", text);
  return de
    ? [
        p(
          "Wir haben in vier Wochen mit 24 Menschen gesprochen, die regelmäßig am Hafen einkaufen. Dieses Papier fasst zusammen, was wir gehört haben und was wir daraus machen.",
        ),
        h("Was wir gelernt haben"),
        p(
          "Die meisten kommen **wegen der Menschen**, nicht wegen der Preise. Wer einmal beraten wurde, kommt im Schnitt dreimal so oft wieder.",
        ),
        li("Beratung ist der häufigste Grund für den zweiten Besuch"),
        li("Öffnungszeiten sind unklar", [li("vor allem am Samstag")]),
        li("Die Website findet kaum jemand"),
        h("Was wir vorschlagen"),
        no("Öffnungszeiten überall gleich anschreiben"),
        no("Beratung sichtbar machen, im Laden und im Netz"),
        no("Nach drei Monaten noch einmal fragen"),
        h("Zahlen im Überblick", 2),
        {
          ...block("table", ""),
          content: {
            type: "tableContent",
            headerRows: 1,
            rows: [
              ["Kanal", "Besuche", "Anteil"],
              ["Laden", "1.840", "71 %"],
              ["Website", "512", "20 %"],
              ["Telefon", "231", "9 %"],
            ].map((cells) => ({
              cells: cells.map((text) => [{ type: "text" as const, text, styles: {} }]),
            })),
          },
        },
        block("quote", "Ich komme, weil man mich hier kennt."),
        h("Nächste Schritte"),
        block("checkListItem", "Termin mit dem Team vereinbaren", { checked: true }),
        block("checkListItem", "Entwurf für die Tafel am Eingang", { checked: false }),
      ]
    : [
        p(
          "In four weeks we talked to 24 people who often shop at the harbour. This paper sums up what we heard and what we make of it.",
        ),
        h("What we learned"),
        p(
          "Most of them come **for the people**, not for the prices. Whoever was given advice once comes back three times as often.",
        ),
        li("Advice is the most common reason for a second visit"),
        li("Opening hours are unclear", [li("above all on Saturdays")]),
        li("Hardly anybody finds the website"),
        h("What we suggest"),
        no("Write the same opening hours everywhere"),
        no("Show that there is advice, in the shop and online"),
        no("Ask again after three months"),
        h("Numbers at a glance", 2),
        {
          ...block("table", ""),
          content: {
            type: "tableContent",
            headerRows: 1,
            rows: [
              ["Channel", "Visits", "Share"],
              ["Shop", "1,840", "71%"],
              ["Website", "512", "20%"],
              ["Phone", "231", "9%"],
            ].map((cells) => ({
              cells: cells.map((text) => [{ type: "text" as const, text, styles: {} }]),
            })),
          },
        },
        block("quote", "I come because they know me here."),
        h("Next steps"),
        block("checkListItem", "Find a date with the team", { checked: true }),
        block("checkListItem", "Draft for the board at the entrance", { checked: false }),
      ];
};

const item = (
  title: string,
  description: string,
  quantity: number,
  unit: string,
  unitPrice: number,
  taxRate = 20,
): Item => ({
  title,
  description,
  quantity,
  unit,
  unitPrice,
  taxRate,
  net: Math.round(quantity * unitPrice),
  rhythm: null,
  maxQuantity: null,
});
const sum = (items: Item[], discountPercent = 0) => {
  const rates = [...new Set(items.map(({ taxRate }) => taxRate))].sort((a, b) => b - a);
  const all = items.reduce((total, { net }) => total + net, 0);
  const taxes = rates.map((rate) => {
    const net = Math.round(
      items.filter(({ taxRate }) => taxRate === rate).reduce((total, each) => total + each.net, 0) *
        (1 - discountPercent / 100),
    );
    return { rate, net, tax: Math.round((net * rate) / 100) };
  });
  const net = taxes.reduce((total, each) => total + each.net, 0);
  return {
    discount: all - net,
    discountPercent,
    net,
    taxes,
    gross: net + taxes.reduce((total, { tax }) => total + tax, 0),
  };
};

const invoice = (de: boolean): InvoiceContent => {
  const items = de
    ? [
        item("Interviews", "24 Gespräche mit Auswertung", 24, "Stück", 18_000),
        item("Workshop", "Ein Tag vor Ort, mit Vorbereitung", 1, "Tag", 145_000),
        item("Handbuch", "Gedruckt", 10, "Stück", 1_250, 10),
      ]
    : [
        item("Interviews", "24 conversations with a summary", 24, "pcs", 18_000),
        item("Workshop", "One day on site, with preparation", 1, "day", 145_000),
        item("Handbook", "Printed", 10, "pcs", 1_250, 10),
      ];
  const sums = sum(items, 5);
  return {
    kind: "invoice",
    number: "2026-0042",
    isDraft: false,
    subject: de ? "Befragung am Hafen" : "Survey at the harbour",
    issuedOn: "2026-03-31",
    dueOn: "2026-04-14",
    servedFrom: "2026-03-02",
    servedUntil: "2026-03-27",
    reference: "PO-7781",
    text: de ? "Danke für die gute Zusammenarbeit." : "Thank you for working with us.",
    footer: de ? "Bei Fragen sind wir gerne da." : "We are happy to answer questions.",
    buyer: buyer(),
    currency: "EUR",
    items,
    hasTax: true,
    taxNote: "",
    advances: [],
    payable: sums.gross,
    cancels: null,
    paymentCode: `BCD\n002\n1\nSCT\nBKAUATWW\nStudio Nordlicht GmbH\nAT611904300234573201\nEUR${(sums.gross / 100).toFixed(2)}\n\n\n2026-0042`,
    ...sums,
  };
};
const proposal = (de: boolean): ProposalContent => {
  const once = de
    ? [
        item(
          "Befragung",
          "24 Interviews vor Ort, Leitfaden und Auswertung",
          1,
          "Pauschale",
          480_000,
        ),
        item("Workshop", "Ergebnisse gemeinsam ordnen", 2, "Tage", 120_000),
      ]
    : [
        item("Survey", "24 interviews on site, guide and summary", 1, "flat", 480_000),
        item("Workshop", "Putting the results in order together", 2, "days", 120_000),
      ];
  const monthly = [
    {
      ...item(
        de ? "Begleitung" : "Support",
        de ? "Fragen, Rat und ein Termin im Monat" : "Questions, advice and one meeting a month",
        1,
        de ? "Monat" : "month",
        45_000,
      ),
      rhythm: "monthly" as const,
      maxQuantity: 6,
    },
  ];
  return {
    number: "117",
    version: "1.0",
    isFirstVersion: true,
    title: de ? "Befragung am Hafen" : "Survey at the harbour",
    day: "2026-02-16",
    validUntil: "2026-03-16",
    buyer: buyer(),
    currency: "EUR",
    groups: [
      { rhythm: "once", items: once, ...sum(once) },
      { rhythm: "monthly", items: monthly, ...sum(monthly) },
    ],
    hasTax: true,
    taxNote: "",
  };
};

const titles: Record<RecordType, [de: string, en: string]> = {
  company: ["Hafen & Söhne OG", "Hafen & Söhne OG"],
  contact: ["Mira Sommer", "Mira Sommer"],
  opportunity: ["Befragung am Hafen", "Survey at the harbour"],
  project: ["Neuer Auftritt am Hafen", "A new look for the harbour"],
  task: ["Tafel am Eingang entwerfen", "Design the board at the entrance"],
  document: ["Was Menschen am Hafen suchen", "What people look for at the harbour"],
  meeting: ["Auftakt mit Hafen & Söhne", "Kickoff with Hafen & Söhne"],
  proposal: ["Befragung am Hafen", "Survey at the harbour"],
  invoice: ["Befragung am Hafen", "Survey at the harbour"],
  income: ["Befragung am Hafen", "Survey at the harbour"],
  expense: ["Bahnfahrt Wien–Linz", "Train from Vienna to Linz"],
  goal: ["Mehr Menschen kommen ein zweites Mal", "More people come a second time"],
  idea: ["Samstags länger offen", "Open longer on Saturdays"],
  feedback: ["Öffnungszeiten sind unklar", "Opening hours are unclear"],
};
/** The same names as in the contracts. Dates are days, amounts are in cents, and what is empty is null or "". */
const fields = (de: boolean): Record<RecordType, Record<string, unknown>> => ({
  company: {
    kind: "customer",
    website: "hafen.example",
    email: "hallo@hafen.example",
    phone: "+43 732 12 34 56",
    industry: de ? "Handel" : "Retail",
    region: "Linz",
  },
  contact: {
    role: de ? "Leitung Marketing" : "Head of marketing",
    email: "mira.sommer@hafen.example",
    phone: "+43 660 123 45 67",
  },
  opportunity: {
    stage: "proposal",
    amount: 720_000,
    probability: 60,
    closesOn: "2026-04-30",
    summary: de ? "Will nach Ostern beginnen" : "Wants to start after Easter",
    trigger: de ? "Neuer Standort im Herbst" : "New shop in autumn",
  },
  project: { status: "active", startsOn: "2026-03-02", dueOn: "2026-06-30", area: null, icon: "" },
  task: { status: "next", dueOn: "2026-04-10", waitingFor: "" },
  document: { icon: "⚓" },
  meeting: {
    status: "debriefed",
    type: null,
    on: null,
    startsAt: "2026-03-02T09:00:00.000Z",
    location: "Linz",
  },
  proposal: {
    status: "sent",
    number: 117,
    version: "1.0",
    sentOn: "2026-02-16",
    validUntil: "2026-03-16",
  },
  invoice: { status: "issued", number: "2026-0042", issuedOn: "2026-03-31", dueOn: "2026-04-14" },
  income: {
    amount: 720_000,
    tax: 120_000,
    category: "services",
    dueOn: "2026-04-10",
    paidOn: null,
  },
  expense: {
    amount: 7_800,
    tax: 709,
    category: "travel",
    dueOn: "2026-03-02",
    paidOn: "2026-03-02",
    reference: "R-20311",
  },
  goal: {
    status: "active",
    measuredBy: de
      ? "Anteil der Menschen, die binnen drei Monaten wiederkommen"
      : "Share of people who come back within three months",
    summary: de ? "Von 18 auf 30 Prozent" : "From 18 to 30 percent",
    targetOn: "2026-12-31",
    reviewOn: "2026-07-01",
  },
  idea: {
    status: "open",
    need: de
      ? "Wer arbeitet, schafft es unter der Woche nicht"
      : "People at work cannot come on weekdays",
    product: de ? "Samstags bis 18 Uhr öffnen" : "Open until 6 pm on Saturdays",
  },
  feedback: {
    source: de ? "Gespräch am Hafen" : "Conversation at the harbour",
    saidOn: "2026-03-05",
    important: true,
  },
});

export function sampleRecord(type: RecordType, language: Language): RecordInfo {
  const de = language === "de";
  const text = words(de);
  const party = buyer();
  return {
    id: id(1),
    type,
    title: titles[type][de ? 0 : 1],
    fields: fields(de)[type],
    text,
    preparation: type === "meeting" ? text.slice(0, 3) : [],
    notes: type === "meeting" ? text.slice(3, 9) : [],
    url: `https://unite.example/${type}s/${id(1)}`,
    company: { ...party, id: id(2), website: "hafen.example" },
    contact: { ...party, ...(people(de)[0] as PersonInfo) },
    people: people(de),
    tasks: (de
      ? [
          "Leitfaden schreiben",
          "Gespräche führen",
          "Ergebnisse auswerten",
          "Tafel am Eingang entwerfen",
        ]
      : [
          "Write the guide",
          "Hold the conversations",
          "Sum up the results",
          "Design the board at the entrance",
        ]
    ).map((title, index) => ({
      title,
      isDone: index < 2,
      status: index < 2 ? "done" : "next",
      dueOn: `2026-0${3 + index}-10`,
      assignee: index % 2 ? "Jonas Falk" : "Aylin Berger",
    })),
    related: [
      { id: id(21), type: "document", title: titles.document[de ? 0 : 1] },
      { id: id(22), type: "meeting", title: titles.meeting[de ? 0 : 1] },
    ],
    invoice: type === "invoice" ? invoice(de) : null,
    proposal: type === "proposal" ? proposal(de) : null,
  };
}
/** What a template is drawn with where there is no real record. */
export const sampleContext = (
  type: RecordType | null,
  language: Language,
): Context & { today: string } => ({
  own: own(language === "de"),
  language,
  record: type && sampleRecord(type, language),
  today: "2026-03-02",
});
