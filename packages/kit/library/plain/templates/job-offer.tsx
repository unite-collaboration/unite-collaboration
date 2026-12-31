import { Card, Columns, GREY, Heading, Letter, P, Points, Signatures } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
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
  day: day({ en: "Date", de: "Datum" }),
  job: line({ en: "Job", de: "Stelle" }, { max: 70 }),
  intro: text({ en: "At the beginning", de: "Zu Beginn" }, { max: 900 }),
  startsOn: day({ en: "Starts on", de: "Beginn" }),
  endsOn: day(
    { en: "Ends on", de: "Befristet bis" },
    { hint: { en: "Empty if it is permanent", de: "Leer, wenn es unbefristet ist" } },
  ),
  hours: number({ en: "Hours a week", de: "Stunden pro Woche" }, { min: 0, max: 60 }),
  salary: money({ en: "Gross salary a month", de: "Bruttogehalt pro Monat" }),
  salaryNote: line({ en: "About the salary", de: "Zum Gehalt" }, { max: 60 }),
  place: line({ en: "Place of work", de: "Arbeitsort" }, { max: 60 }),
  benefits: list(
    { en: "What else there is", de: "Was es noch gibt" },
    line({ en: "Benefit", de: "Vorteil" }, { max: 120 }),
    { max: 8 },
  ),
  answerBy: day({ en: "Answer by", de: "Antwort bis" }),
  name: line({ en: "Signed by", de: "Unterschrift von" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Job offer", de: "Jobangebot" },
  description: {
    en: "Offers somebody a job, with everything they need to decide and room to say yes.",
    de: "Bietet jemandem eine Stelle an, mit allem, was man zum Entscheiden braucht, und Platz für ein Ja.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    day: "2026-04-15",
    job: "Projektleitung Forschung",
    intro:
      "Liebe Frau Sommer,\n\ndie Gespräche mit Ihnen haben uns überzeugt, und wir möchten gerne mit Ihnen arbeiten. Hier ist unser Angebot:",
    startsOn: "2026-06-01",
    endsOn: "",
    hours: 32,
    salary: 385_000,
    salaryNote: "14-mal im Jahr",
    place: "Wien, bis zu drei Tage zu Hause",
    benefits: [
      "Fünf Tage im Jahr für Weiterbildung, bezahlt von uns",
      "Klimaticket und ein eigenes Notebook",
      "Sechs Wochen Urlaub",
    ],
    answerBy: "2026-04-30",
    name: "Aylin Berger",
  },
  start: ({ language, today }) => ({ language, day: today, hours: 0, salary: 0 }),
  component: ({ config }) => <Offer {...config} />,
});

function Offer(props: z.output<typeof config>) {
  const { job, intro, startsOn, endsOn, hours, salary, benefits, answerBy, name } = props;
  const { record, own, t, day, money, number } = useAsset();
  const contact = record?.contact;
  const by = answerBy && day(answerBy, "long");
  const facts = [
    {
      label: t("Beginn", "Start"),
      value: startsOn && day(startsOn, "long"),
      note: endsOn
        ? `${t("befristet bis", "until")} ${day(endsOn)}`
        : t("unbefristet", "permanent"),
    },
    {
      label: t("Arbeitszeit", "Hours"),
      value: hours > 0 && number(hours),
      note: t("Stunden pro Woche", "hours a week"),
    },
    {
      label: t("Bruttogehalt pro Monat", "Gross salary a month"),
      value: salary > 0 && money(salary),
      note: props.salaryNote,
    },
  ].filter(({ value }) => value);
  return (
    <Letter
      title={
        job
          ? `${t("Ihre Stelle bei uns", "Your job with us")}: ${job}`
          : t("Ihre Stelle bei uns", "Your job with us")
      }
      to={contact ? { name: contact.name, person: "", address: contact.address } : null}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day)],
        [t("Antwort bis", "Answer by"), answerBy && day(answerBy)],
      ]}
    >
      <P>{intro}</P>
      {facts.length > 0 && (
        <Box style={{ marginVertical: 6 }}>
          <Columns gap={10}>
            {facts.map(({ label, value, note }) => (
              <Card key={label}>
                <Text style={{ fontSize: 8, color: GREY }}>{label}</Text>
                <Text style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.5 }}>{value}</Text>
                <Text style={{ fontSize: 8, color: GREY }}>{note}</Text>
              </Card>
            ))}
          </Columns>
        </Box>
      )}
      {props.place && <P>{`**${t("Arbeitsort", "Place of work")}:** ${props.place}`}</P>}
      {benefits.some(Boolean) && (
        <Heading level={2}>{t("Was es noch gibt", "What else there is")}</Heading>
      )}
      <Points items={benefits} />
      <P style={{ marginTop: 6 }}>
        {t(
          `Wenn Sie Ja sagen möchten, schicken Sie uns diesen Brief${by && ` bis ${by}`} unterschrieben zurück. Danach bekommen Sie den Dienstvertrag. Wenn noch etwas offen ist, rufen Sie uns bitte an.`,
          `If you would like to say yes, please sign this letter and send it back${by && ` by ${by}`}. You will then receive the contract. If anything is unclear, please call us.`,
        )}
      </P>
      <Signatures
        people={[
          { name: name || own.name, role: name && own.name },
          {
            name: contact?.name || t("Ihre Unterschrift", "Your signature"),
            role: t("Ja, ich nehme das Angebot an", "Yes, I accept the offer"),
          },
        ]}
      />
    </Letter>
  );
}
