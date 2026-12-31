import { Heading, Meter, Note, P, Sheet, Signatures, Small, Table } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  money,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  person: line({ en: "Who has paid", de: "Wer bezahlt hat" }, { max: 60 }),
  from: day({ en: "From", de: "Von" }),
  until: day({ en: "Until", de: "Bis" }),
  entries: list(
    { en: "Expenses", de: "Auslagen" },
    group(
      { en: "Expense", de: "Auslage" },
      {
        day: day({ en: "Date", de: "Datum" }),
        title: line({ en: "What for", de: "Wofür" }, { max: 100 }),
        kind: line({ en: "Category", de: "Kategorie" }, { max: 24 }),
        receipt: line({ en: "Receipt no.", de: "Beleg Nr." }, { max: 6 }),
        amount: money({ en: "Amount with VAT", de: "Betrag inkl. USt" }),
      },
    ),
    { max: 60 },
  ),
  iban: line({ en: "Pay back to (IBAN)", de: "Erstatten auf (IBAN)" }, { max: 42 }),
  note: text({ en: "Note", de: "Anmerkung" }, { max: 500 }),
});

export default defineTemplate({
  name: { en: "Expense report", de: "Auslagenabrechnung" },
  description: {
    en: "What somebody has paid for the company and gets back, with the receipts and a sum for each category.",
    de: "Was jemand für die Firma ausgelegt hat und zurückbekommt, mit Belegen und einer Summe je Kategorie.",
  },
  records: ["expense"],
  config,
  example: {
    language: "de",
    person: "Jonas Falk",
    from: "2026-03-01",
    until: "2026-03-31",
    entries: [
      { day: "2026-03-02", title: "Bahn Wien–Linz", kind: "Reise", receipt: "1", amount: 7_800 },
      { day: "2026-03-02", title: "Mittagessen", kind: "Bewirtung", receipt: "2", amount: 5_460 },
      { day: "2026-03-09", title: "Plakatpapier", kind: "Material", receipt: "3", amount: 4_390 },
      { day: "2026-03-10", title: "Tageskarte", kind: "Reise", receipt: "4", amount: 580 },
      { day: "2026-03-18", title: "Gutscheine", kind: "Befragung", receipt: "5", amount: 18_000 },
    ],
    iban: "AT48 3200 0000 1234 5864",
    note: "Beim Mittagessen mit Hafen & Söhne waren drei Personen dabei. Die Namen stehen auf der Rückseite des Belegs.",
  },
  start: ({ record, language, today }) => {
    const paidOn = String(record?.fields.paidOn ?? today).slice(0, 10);
    const amount = Math.round(Number(record?.fields.amount) || 0);
    const entry = { day: paidOn, title: record?.title.slice(0, 100) ?? "", kind: "" };
    return { language, entries: record ? [{ ...entry, receipt: "1", amount }] : [] };
  },
  component: ({ config }) => <Report {...config} />,
});

function Report({ person, from, until, entries, iban, note }: z.output<typeof config>) {
  const { t, day, money } = useAsset();
  const total = entries.reduce((sum, { amount }) => sum + amount, 0);
  const categories = new Map<string, number>();
  for (const { kind, amount } of entries)
    if (kind) categories.set(kind, (categories.get(kind) ?? 0) + amount);
  return (
    <Sheet
      title={t("Auslagenabrechnung", "Expense report")}
      facts={[
        [t("Wer bezahlt hat", "Paid by"), person],
        [
          t("Zeitraum", "Period"),
          [from, until]
            .filter(Boolean)
            .map((each) => day(each))
            .join(" – "),
        ],
        [t("Zu erstatten", "To pay back"), money(total)],
      ]}
    >
      <Table
        columns={[
          { title: t("Datum", "Date"), width: 56 },
          { title: t("Wofür", "What for") },
          { title: t("Kategorie", "Category"), width: 90 },
          { title: t("Beleg", "Receipt"), width: 44 },
          { title: t("Betrag inkl. USt", "Amount with VAT"), width: 80, align: "right" },
        ]}
        rows={entries.map((entry) => [
          entry.day && day(entry.day),
          entry.title,
          entry.kind,
          entry.receipt,
          money(entry.amount),
        ])}
        total={["", t("Summe", "Total"), "", "", money(total)]}
      />
      {categories.size > 1 && (
        <Box together>
          <Heading level={2}>{t("Nach Kategorie", "By category")}</Heading>
          {[...categories].map(([category, amount]) => (
            <Meter
              key={category}
              label={category}
              value={total > 0 ? amount / total : 0}
              note={money(amount)}
            />
          ))}
        </Box>
      )}
      <P style={{ marginTop: 8 }}>{note}</P>
      {iban && (
        <Note
          title={t("Bitte überweisen auf", "Please transfer to")}
        >{`${person ? `${person}, ` : ""}${iban}`}</Note>
      )}
      <Small>
        {t(
          "Alle Belege liegen im Original oder als Datei bei.",
          "All receipts are attached, as originals or as files.",
        )}
      </Small>
      <Signatures
        people={[
          { name: person || t("Wer bezahlt hat", "Paid by") },
          { name: t("Freigegeben von", "Approved by") },
        ]}
      />
    </Sheet>
  );
}
