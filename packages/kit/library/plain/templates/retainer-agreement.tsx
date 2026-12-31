import { Card, Columns, Heading, P, Points, Sheet, Signatures, Small, Stats } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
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

const config = z.strictObject({
  language: language(),
  services: list(
    { en: "What it is for", de: "Wofür" },
    line({ en: "Service", de: "Leistung" }, { max: 140 }),
    { max: 10 },
  ),
  hours: number({ en: "Hours a month", de: "Stunden pro Monat" }, { min: 0, max: 1_000 }),
  fee: money({ en: "Net price a month", de: "Preis pro Monat, netto" }),
  extra: money({ en: "Net price of each further hour", de: "Preis je weiterer Stunde, netto" }),
  startsOn: day({ en: "Starts on", de: "Beginnt am" }),
  notice: number({ en: "Notice in months", de: "Kündigungsfrist in Monaten" }, { min: 0, max: 24 }),
  keeps: flag({
    en: "Unused hours last a month longer",
    de: "Offene Stunden gelten einen Monat länger",
  }),
  more: text({ en: "Agreed as well", de: "Außerdem vereinbart" }, { max: 1_500 }),
});

export default defineTemplate({
  name: { en: "Retainer agreement", de: "Betreuungsvertrag" },
  description: {
    en: "A fixed number of hours every month for a fixed price, with a customer you work for all the time.",
    de: "Jeden Monat eine feste Zahl an Stunden zum festen Preis, für Kunden, die man laufend betreut.",
  },
  records: ["company", "contact"],
  config,
  example: {
    language: "de",
    services: [
      "Fragen zu laufenden Projekten beantworten",
      "Interviews vorbereiten und begleiten",
      "Ein gemeinsamer Termin im Monat, vor Ort oder per Video",
    ],
    hours: 10,
    fee: 95_000,
    extra: 11_000,
    startsOn: "2026-05-01",
    notice: 2,
    keeps: true,
    more: "Fahrten nach Linz sind im Preis enthalten.",
  },
  start: ({ language, today }) => ({
    language,
    hours: 0,
    fee: 0,
    extra: 0,
    notice: 1,
    startsOn: today,
  }),
  component: ({ config }) => <Retainer {...config} />,
});

function Retainer(props: z.output<typeof config>) {
  const { services, hours, fee, extra, startsOn, notice, keeps, more } = props;
  const { record, own, t, day, money, number } = useAsset();
  const customer = record?.company ?? record?.contact;
  const parties = [
    {
      role: t("Auftraggeber", "Customer"),
      name: customer?.name ?? "",
      address: customer?.address ?? [],
    },
    { role: t("Auftragnehmer", "Contractor"), name: own.name, address: own.address },
  ].filter(({ name }) => name);
  const numbers = [
    { value: number(hours), label: t("Stunden pro Monat", "Hours a month"), is: hours },
    { value: money(fee), label: t("pro Monat, netto", "a month, net"), is: fee },
    {
      value: money(extra),
      label: t("je weiterer Stunde, netto", "for each further hour, net"),
      is: extra,
    },
  ].filter(({ is }) => is > 0);
  const from = startsOn && day(startsOn, "long");
  // The first line of each is its title.
  const clauses = [
    t(
      `Stunden\nDer Auftragnehmer hält jeden Monat die vereinbarten Stunden frei und schreibt mit, wofür sie verwendet wurden. Was in einem Monat offen bleibt, ${keeps ? "kann im nächsten verwendet werden und verfällt danach" : "verfällt"}. Mehr Stunden gibt es nur, wenn der Auftraggeber vorher zustimmt.`,
      `Hours\nThe contractor keeps the agreed hours free every month and records what they were used for. What is left in one month ${keeps ? "can be used in the next one and expires after that" : "expires"}. There are further hours only if the customer agrees beforehand.`,
    ),
    t(
      "Bezahlung\nDer Betrag wird am Anfang jedes Monats verrechnet, weitere Stunden am Ende. Dazu kommt die gesetzliche Umsatzsteuer.",
      "Payment\nThe price is charged at the beginning of each month, further hours at its end. VAT is added as the law requires.",
    ),
    t(
      `Dauer\nDer Vertrag beginnt ${from ? `am ${from}` : "mit der Unterschrift"} und gilt auf unbestimmte Zeit. Beide können ihn ${notice ? `mit einer Frist von ${notice === 1 ? "einem Monat" : `${notice} Monaten`} ` : ""}zum Monatsende schriftlich kündigen.`,
      `Duration\nThe agreement starts ${from ? `on ${from}` : "when it is signed"} and has no fixed end. Both can end it in writing ${notice ? `with ${notice === 1 ? "one month's" : `${notice} months'`} notice ` : ""}to the end of a month.`,
    ),
    `${t("Außerdem vereinbart", "Agreed as well")}\n${more}`,
  ]
    .map((clause) => clause.split(/\n([\s\S]*)/))
    .filter(([, words]) => words?.trim());
  return (
    <Sheet kicker={t("Vertrag", "Agreement")} title={t("Laufende Betreuung", "Ongoing support")}>
      <Columns gap={12}>
        {parties.map(({ role, name, address }) => (
          <Card key={role}>
            <Small>{role}</Small>
            <Text style={{ fontWeight: 600 }}>{name}</Text>
            <Text>{address.join(", ")}</Text>
          </Card>
        ))}
      </Columns>
      {numbers.length > 0 && <Stats items={numbers} />}
      {services.some(Boolean) && (
        <Heading level={2}>{t("Wofür die Stunden da sind", "What the hours are for")}</Heading>
      )}
      <Points items={services} />
      {clauses.map(([title = "", words = ""], index) => (
        <Box key={title}>
          <Heading level={2}>{`${index + 1}. ${title}`}</Heading>
          <P>{words}</P>
        </Box>
      ))}
      <Signatures people={parties.map(({ name, role }) => ({ name, role }))} />
    </Sheet>
  );
}
