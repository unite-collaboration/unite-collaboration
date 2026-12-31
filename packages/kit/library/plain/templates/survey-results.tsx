import { GREY, Heading, Points, Quote, Sheet, Small, Stats, useColors } from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  Inline,
  language,
  line,
  list,
  mix,
  number,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const question = group(
  { en: "Question", de: "Frage" },
  {
    title: text({ en: "Question", de: "Frage" }, { max: 200 }),
    finding: text({ en: "What it shows", de: "Was es zeigt" }, { max: 240 }),
    unit: choice(
      { en: "Numbers are", de: "Die Zahlen sind" },
      {
        percent: { en: "Percent", de: "Prozent" },
        count: { en: "Answers", de: "Nennungen" },
        points: { en: "Points", de: "Punkte" },
      },
    ),
    answers: list(
      { en: "Answers", de: "Antworten" },
      group(
        { en: "Answer", de: "Antwort" },
        {
          label: line({ en: "Answer", de: "Antwort" }, { max: 80 }),
          value: number({ en: "Number", de: "Zahl" }, { min: 0, max: 1e9 }),
        },
      ),
      { max: 15 },
    ),
    base: number(
      { en: "How many have answered it", de: "Wie viele geantwortet haben" },
      { min: 0, max: 1e9 },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 260 }),
  numbers: list(
    { en: "Most important numbers", de: "Wichtigste Zahlen" },
    group(
      { en: "Number", de: "Zahl" },
      {
        value: line({ en: "Number", de: "Zahl" }, { max: 8 }),
        label: line({ en: "What it says", de: "Was sie sagt" }, { max: 60 }),
      },
    ),
    { max: 4 },
  ),
  questions: list({ en: "Questions", de: "Fragen" }, question, { max: 30 }),
  quotes: list(
    { en: "In their own words", de: "In eigenen Worten" },
    group(
      { en: "Quote", de: "Zitat" },
      {
        words: text({ en: "Quote", de: "Zitat" }, { max: 300 }),
        name: line({ en: "Who", de: "Wer" }, { max: 60 }),
      },
    ),
    { max: 10 },
  ),
  conclusions: list(
    { en: "What follows from it", de: "Was daraus folgt" },
    text({ en: "Entry", de: "Punkt" }, { max: 240 }),
    { max: 10 },
  ),
  method: text({ en: "How we asked", de: "Wie wir gefragt haben" }, { max: 600 }),
});

export default defineTemplate({
  name: { en: "Survey results", de: "Umfrageergebnisse" },
  description: {
    en: "The answers to a survey as bars with numbers, one finding for each question, and how it was asked.",
    de: "Die Antworten einer Umfrage als Balken mit Zahlen, eine Erkenntnis pro Frage, und wie gefragt wurde.",
  },
  records: ["document", "project"],
  config,
  example: {
    language: "de",
    title: "Was Menschen am Hafen suchen",
    lead: "Beratung zieht mehr als der Preis, und die Öffnungszeiten kennt kaum jemand sicher.",
    numbers: [
      { value: "212", label: "Antworten in zwei Wochen" },
      { value: "64 %", label: "waren schon öfter hier" },
      { value: "4,4", label: "von 5 Punkten für die Beratung" },
    ],
    questions: [
      {
        title: "Warum kommen Sie wieder?",
        finding: "**Drei von fünf** nennen die Beratung.",
        unit: "percent",
        answers: [
          { label: "Wegen der Beratung", value: 61 },
          { label: "Weil es in der Nähe ist", value: 44 },
          { label: "Wegen der Auswahl", value: 32 },
          { label: "Wegen der Preise", value: 12 },
        ],
        base: 136,
      },
      {
        title: "Wo haben Sie die Öffnungszeiten nachgesehen?",
        finding: "Die eigene Website kommt erst an dritter Stelle.",
        unit: "count",
        answers: [
          { label: "Im Kartendienst", value: 88 },
          { label: "Gar nicht, einfach hingegangen", value: 61 },
          { label: "Auf der Website", value: 39 },
          { label: "Am Telefon", value: 24 },
        ],
        base: 212,
      },
    ],
    quotes: [{ words: "„Ich komme, weil man mich hier kennt.“", name: "Kundin, 58" }],
    conclusions: ["Zeiten zuerst im Kartendienst richtigstellen", "Beratung am Eingang zeigen"],
    method:
      "Fragebogen an der Kassa und auf der Website, 2. bis 15. März 2026. Die Teilnahme war freiwillig, die Ergebnisse sind deshalb nicht repräsentativ. Bei der ersten Frage waren mehrere Antworten möglich.",
  },
  start: ({ language, record }) => ({
    language,
    title: shorten(record?.title ?? "", 90),
    questions: sectionsOf(record?.text ?? [])
      .filter(({ title }) => title.endsWith("?"))
      .slice(0, 30)
      .map(({ title, paragraphs }) => ({
        title: shorten(title, 200),
        finding: shorten(paragraphs[0] ?? "", 240),
        unit: "percent" as const,
        answers: [],
        base: 0,
      })),
  }),
  component: ({ config }) => <Survey {...config} />,
});

function Question({
  index,
  title,
  finding,
  unit,
  answers,
  base,
}: { index: number } & z.output<typeof question>) {
  const { t, number, percent } = useAsset();
  const { color, accent } = useColors();
  const highest = Math.max(...answers.map(({ value }) => value), 0);
  const whole = unit === "percent" ? Math.max(100, highest) : highest;
  return (
    <Box together style={{ marginBottom: 18 }}>
      <Row style={{ gap: 10 }}>
        <Text
          style={{ width: 16, fontSize: 11.5, lineHeight: 1.4, fontWeight: 700, color: accent }}
        >
          {index + 1}
        </Text>
        <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 1.4, fontWeight: 600 }}>{title}</Text>
      </Row>
      <Box style={{ paddingLeft: 26 }}>
        {finding && (
          <Text style={{ marginBottom: 3 }}>
            <Inline>{finding}</Inline>
          </Text>
        )}
        <Box style={{ marginTop: 5, gap: 5 }}>
          {answers.map(({ label, value }, at) => (
            <Row key={String(at)} style={{ alignItems: "center", gap: 10 }}>
              <Text style={{ width: 150, fontSize: 9, lineHeight: 1.3 }}>{label}</Text>
              <Box style={{ flex: 1, height: 13, borderRadius: 2, backgroundColor: "#f1f1f4" }}>
                <Box
                  style={{
                    height: 13,
                    borderRadius: 2,
                    width: `${whole ? (value / whole) * 100 : 0}%`,
                    backgroundColor: value === highest ? color : mix(color, "#ffffff", 0.5),
                  }}
                />
              </Box>
              <Text
                style={{ width: 56, textAlign: "right", fontWeight: value === highest ? 700 : 500 }}
              >
                {unit === "percent" ? percent(value) : number(value)}
              </Text>
            </Row>
          ))}
        </Box>
        {base > 0 && (
          <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY, marginTop: 5 }}>
            {t(`${number(base)} haben geantwortet`, `${number(base)} have answered`)}
          </Text>
        )}
      </Box>
    </Box>
  );
}

function Survey({
  title,
  lead,
  numbers,
  questions,
  quotes,
  conclusions,
  method,
}: z.output<typeof config>) {
  const { t } = useAsset();
  return (
    <Sheet kicker={t("Umfrageergebnisse", "Survey results")} title={title} lead={lead}>
      {numbers.length > 0 && <Stats items={numbers} />}
      <Box style={{ marginTop: 14 }}>
        {questions.map((each, index) => (
          <Question key={String(index)} index={index} {...each} />
        ))}
      </Box>
      {quotes.length > 0 && (
        <Heading level={2}>{t("In eigenen Worten", "In their own words")}</Heading>
      )}
      {quotes.map((quote, index) => (
        <Quote key={String(index)} {...quote} />
      ))}
      {conclusions.some(Boolean) && (
        <Heading level={2}>{t("Was daraus folgt", "What follows from it")}</Heading>
      )}
      <Points kind="number" items={conclusions} />
      {method && <Heading level={3}>{t("Wie wir gefragt haben", "How we asked")}</Heading>}
      {method && <Small>{method}</Small>}
    </Sheet>
  );
}
