import { Card, Columns, P, Sheet, Signatures, Small, Sum, Table } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  money,
  number,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const receipt = group(
  { en: "Receipt", de: "Beleg" },
  {
    day: day({ en: "Date", de: "Datum" }),
    title: line({ en: "What for", de: "Wofür" }, { max: 100 }),
    amount: money({ en: "Amount with VAT", de: "Betrag inkl. USt" }),
  },
);
const config = z.strictObject({
  language: language(),
  person: line({ en: "Who has travelled", de: "Wer gereist ist" }, { max: 60 }),
  route: line({ en: "From where to where", de: "Von wo nach wo" }, { max: 70 }),
  purpose: line({ en: "What for", de: "Zweck der Reise" }, { max: 140 }),
  from: day({ en: "First day", de: "Erster Tag" }),
  until: day({ en: "Last day", de: "Letzter Tag" }),
  kilometres: number(
    { en: "Kilometres by own car", de: "Kilometer mit dem eigenen Auto" },
    { min: 0, max: 100_000 },
  ),
  kilometreRate: money({ en: "For each kilometre", de: "Pro Kilometer" }),
  days: number({ en: "Days with an allowance", de: "Tage mit Taggeld" }, { min: 0, max: 365 }),
  dayRate: money({ en: "Allowance for a day", de: "Taggeld pro Tag" }),
  receipts: list({ en: "Receipts", de: "Belege" }, receipt, { max: 40 }),
  advance: money({ en: "Already received", de: "Schon erhalten" }),
  note: text({ en: "Note", de: "Anmerkung" }, { max: 500 }),
});

export default defineTemplate({
  name: { en: "Travel expenses", de: "Reisekostenabrechnung" },
  description: {
    en: "One trip: kilometres, daily allowance and receipts, added up to what is paid back.",
    de: "Eine Reise: Kilometer, Taggeld und Belege, zusammengezählt zu dem, was erstattet wird.",
  },
  records: [],
  config,
  example: {
    language: "de",
    person: "Jonas Falk",
    route: "Wien – Linz – Wien",
    purpose: "Interviews am Hafen und Vorbereitung des Workshops",
    from: "2026-03-09",
    until: "2026-03-11",
    kilometres: 372,
    kilometreRate: 50,
    days: 3,
    dayRate: 3_000,
    receipts: [
      { day: "2026-03-09", title: "Hotel, zwei Nächte mit Frühstück", amount: 19_800 },
      { day: "2026-03-09", title: "Parkgarage", amount: 2_400 },
      { day: "2026-03-10", title: "Straßenbahn, Tageskarte", amount: 580 },
    ],
    advance: 10_000,
    note: "Das Mittagessen am 10. März hat Hafen & Söhne bezahlt.",
  },
  start: ({ language }) => ({
    language,
    kilometres: 0,
    kilometreRate: 0,
    days: 0,
    dayRate: 0,
    advance: 0,
  }),
  component: ({ config }) => <Travel {...config} />,
});

function Travel(props: z.output<typeof config>) {
  const { person, purpose, from, until, kilometres, kilometreRate, days, dayRate } = props;
  const { receipts, advance } = props;
  const { t, day, money, number } = useAsset();
  const road = Math.round(kilometres * kilometreRate);
  const allowance = Math.round(days * dayRate);
  const spent = receipts.reduce((sum, { amount }) => sum + amount, 0);
  const total = road + allowance + spent;
  const parts = [
    {
      title: t("Fahrt", "Distance"),
      amount: road,
      note: `${number(kilometres)} km × ${money(kilometreRate)}`,
    },
    {
      title: t("Taggeld", "Allowance"),
      amount: allowance,
      note: `${number(days)} ${days === 1 ? t("Tag", "day") : t("Tage", "days")} × ${money(dayRate)}`,
    },
    {
      title: t("Belege", "Receipts"),
      amount: spent,
      note: `${receipts.length} ${t("Stück", "in all")}`,
    },
  ].filter(({ amount }) => amount > 0);
  return (
    <Sheet
      kicker={t("Reisekostenabrechnung", "Travel expenses")}
      title={props.route || t("Reise", "Trip")}
      lead={purpose}
      facts={[
        [t("Wer gereist ist", "Travelled by"), person],
        [
          t("Zeitraum", "Period"),
          [from, until]
            .filter(Boolean)
            .map((each) => day(each))
            .join(" – "),
        ],
        [t("Zu erstatten", "To pay back"), money(total - advance)],
      ]}
    >
      {parts.length > 0 && (
        <Columns gap={10}>
          {parts.map(({ title, amount, note }) => (
            <Card key={title}>
              <Small>{title}</Small>
              <Text style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.5 }}>
                {money(amount)}
              </Text>
              <Small>{note}</Small>
            </Card>
          ))}
        </Columns>
      )}
      {receipts.length > 0 && (
        <Table
          columns={[
            { title: t("Beleg", "Receipt"), width: 34 },
            { title: t("Datum", "Date"), width: 60 },
            { title: t("Wofür", "What for") },
            { title: t("Betrag inkl. USt", "Amount with VAT"), width: 90, align: "right" },
          ]}
          rows={receipts.map((each, index) => [
            String(index + 1),
            each.day && day(each.day),
            each.title,
            money(each.amount),
          ])}
        />
      )}
      <Box together style={{ marginTop: 6, marginBottom: 12 }}>
        {parts.map(({ title, amount }) => (
          <Sum key={title} label={title} value={money(amount)} />
        ))}
        {advance > 0 && (
          <Sum label={t("Schon erhalten", "Already received")} value={money(-advance)} />
        )}
        <Sum label={t("Zu erstatten", "To pay back")} value={money(total - advance)} isLast />
      </Box>
      <P>{props.note}</P>
      <Signatures
        people={[
          { name: person || t("Wer gereist ist", "Travelled by") },
          { name: t("Freigegeben von", "Approved by") },
        ]}
      />
    </Sheet>
  );
}
