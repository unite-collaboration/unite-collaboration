import {
  Area,
  Bars,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Rule,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  language,
  line,
  list,
  number,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const fact = (en: string, de: string) => line({ en, de }, { max: 40 });

export default defineTemplate({
  name: { en: "Study summary", de: "Studie auf einer Seite" },
  description: {
    en: "A study on one page: the question, the answer, how it was asked, up to four findings and what they do not say.",
    de: "Eine Studie auf einer Seite: die Frage, die Antwort, wie gefragt wurde, bis zu vier Ergebnisse und was sie nicht sagen.",
  },
  records: ["document"],
  config: z.strictObject({
    language: language(),
    question: line({ en: "Question", de: "Frage" }, { max: 80 }),
    answer: text({ en: "Answer in one sentence", de: "Antwort in einem Satz" }, { max: 150 }),
    who: fact("Who was asked", "Wer befragt wurde"),
    how: fact("How", "Wie"),
    when: fact("When", "Wann"),
    findings: list(
      { en: "Findings", de: "Ergebnisse" },
      group(
        { en: "Finding", de: "Ergebnis" },
        {
          title: line({ en: "Title", de: "Titel" }, { max: 40 }),
          text: text({ en: "Text", de: "Text" }, { max: 120 }),
        },
      ),
      { max: 4 },
    ),
    chart: line({ en: "Above the chart", de: "Über dem Diagramm" }, { max: 70 }),
    unit: line({ en: "Unit", de: "Einheit" }, { max: 6 }),
    values: list(
      { en: "Values", de: "Werte" },
      group(
        { en: "Value", de: "Wert" },
        {
          label: line({ en: "Name", de: "Name" }, { max: 30 }),
          value: number({ en: "Value", de: "Wert" }, { min: 0 }),
        },
      ),
      { max: 4 },
    ),
    limits: text({ en: "What it does not say", de: "Was sie nicht sagt" }, { max: 150 }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    question: "Warum kommt jemand ein zweites Mal?",
    answer:
      "Wegen der Beratung. Wer im Laden einmal gut beraten wurde, kommt dreimal so oft wieder.",
    who: "24 Kundinnen und Kunden",
    how: "Interviews im Laden, je 20 Minuten",
    when: "2. bis 27. März 2026",
    findings: [
      {
        title: "Menschen vor Preisen",
        text: "Nur drei von 24 nennen den Preis, wenn sie frei erzählen. Sechzehn erzählen von einer Person.",
      },
      {
        title: "Unklare Zeiten kosten Besuche",
        text: "Jede dritte Person stand schon einmal vor verschlossener Tür, fast immer an einem Samstag.",
      },
      {
        title: "Das Netz spielt kaum mit",
        text: "Die Website kennt fast niemand. Wer sie kennt, sucht dort nur die Telefonnummer.",
      },
      {
        title: "Bleiben ist ein Grund",
        text: "Wer sich hinsetzen konnte, erzählt länger davon als von dem, was gekauft wurde.",
      },
    ],
    chart: "Was zum Wiederkommen genannt wird",
    unit: "%",
    values: [
      { label: "Beratung", value: 64 },
      { label: "Klare Öffnungszeiten", value: 41 },
      { label: "Auswahl", value: 28 },
      { label: "Preis", value: 12 },
    ],
    limits:
      "24 Gespräche zeigen, welche Gründe es gibt, nicht wie häufig sie in der ganzen Stadt sind. Wer nie wiederkam, fehlt hier.",
    tone: "blue",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const paragraphs = sections.flatMap((section) => section.paragraphs);
    const points = sections.find((section) => section.points.length)?.points ?? [];
    return {
      language,
      question: shorten(record?.title ?? "", 80),
      answer: shorten(paragraphs[1] ?? paragraphs[0] ?? "", 150),
      findings: points.slice(0, 4).map((point) => ({
        title: point.length > 40 ? "" : point,
        text: point.length > 40 ? shorten(point, 120) : "",
      })),
      tone: "blue",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { question, answer, findings, values, limits, tone } = config;
    const facts = [
      [t("Wer", "Who"), config.who],
      [t("Wie", "How"), config.how],
      [t("Wann", "When"), config.when],
    ].filter(([, value]) => value) as [string, string][];
    return (
      <Canvas tone="paper" padding={0}>
        <Box style={{ padding: 38, paddingBottom: 24 }}>
          <Kicker>{t("Die Frage", "The question")}</Kicker>
          <Headline size={sizeFor(question, 58, 32)}>{question}</Headline>
        </Box>
        {answer && (
          <Area tone={tone} style={{ paddingHorizontal: 38, paddingTop: 20, paddingBottom: 22 }}>
            <Kicker>{t("Die Antwort", "The answer")}</Kicker>
            <Lead size={20} style={{ marginTop: 0 }}>
              {answer}
            </Lead>
          </Area>
        )}
        <Box style={{ flex: 1, padding: 38, paddingTop: 22, paddingBottom: 26 }}>
          <Row style={{ gap: 18 }}>
            {facts.map(([label, value]) => (
              <Box key={label} style={{ flex: 1 }}>
                <Caption>{label}</Caption>
                <Body size={11}>{value}</Body>
              </Box>
            ))}
          </Row>
          <Box style={{ flex: 1, justifyContent: "center" }}>
            <Row style={{ flexWrap: "wrap", columnGap: 24, rowGap: 18 }}>
              {findings.map((finding, index) => (
                <Finding key={String(index)} number={index + 1} {...finding} />
              ))}
            </Row>
          </Box>
          {values.length > 0 && (
            <Box>
              <Rule thick style={{ marginBottom: 12 }} />
              <Headline size={15} style={{ marginBottom: 12 }}>
                {config.chart}
              </Headline>
              <Bars items={values} unit={config.unit} size={9.5} />
            </Box>
          )}
          <Row style={{ gap: 24, marginTop: 20, alignItems: "flex-end" }}>
            <Box style={{ flex: 1 }}>
              <Caption>
                {limits &&
                  `**${t("Was die Studie nicht sagt", "What this study does not say")}** ${limits}`}
              </Caption>
            </Box>
            <Brand size={10} height={18} />
          </Row>
        </Box>
      </Canvas>
    );
  },
});

function Finding({
  number: at,
  title,
  text: words,
}: {
  number: number;
  title: string;
  text: string;
}) {
  const { accent } = useTone();
  return (
    <Row style={{ width: 247, gap: 10 }}>
      <Headline size={36} style={{ width: 28, color: accent }}>
        {String(at)}
      </Headline>
      <Box style={{ flex: 1 }}>
        <Headline size={15} style={{ marginBottom: 4 }}>
          {title}
        </Headline>
        <Body size={10.5}>{words}</Body>
      </Box>
    </Row>
  );
}
