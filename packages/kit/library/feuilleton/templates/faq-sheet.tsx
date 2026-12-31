import {
  Area,
  Body,
  Caption,
  Headline,
  Lead,
  Pages,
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
  mm,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Questions and answers", de: "Fragen und Antworten" },
  description: {
    en: "The questions people ask again and again, each with a short answer, to hand out or to put up.",
    de: "Die Fragen, die immer wieder kommen, jede mit einer kurzen Antwort, zum Mitgeben oder Aufhängen.",
  },
  records: ["document", "feedback"],
  config: z.strictObject({
    language: language(),
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    lead: text({ en: "Below it", de: "Darunter" }, { max: 180 }),
    questions: list(
      { en: "Questions", de: "Fragen" },
      group(
        { en: "Question", de: "Frage" },
        {
          question: line({ en: "Question", de: "Frage" }, { max: 120 }),
          answer: text({ en: "Answer", de: "Antwort" }, { max: 700 }),
        },
      ),
      { max: 30 },
    ),
    contact: line({ en: "Whom to ask else", de: "Wen man sonst fragt" }, { max: 100 }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    title: "Was ihr uns am Tisch gefragt habt",
    lead: "Seit März steht am Fenster ein Tisch für Fragen. Diese hier kamen am häufigsten.",
    questions: [
      {
        question: "Wann habt ihr am Samstag offen?",
        answer:
          "Von 9 bis 19 Uhr, das ganze Jahr. Dieselben Zeiten stehen an der Tür, im Netz und auf dem Anrufbeantworter.",
      },
      {
        question: "Muss ich etwas kaufen, wenn ich mich hinsetze?",
        answer: "Nein. Der Tisch ist zum Reden da. Kaffee gibt es auch ohne Einkauf.",
      },
      {
        question: "Repariert ihr auch, was ich woanders gekauft habe?",
        answer:
          "Ja, wenn wir es können. Bring es am besten an einem **Donnerstag** vorbei, dann ist jemand aus der Werkstatt da. Einen Kostenvoranschlag machen wir gratis.",
      },
      {
        question: "Warum fragt ihr so viel?",
        answer:
          "Weil wir es nicht besser wissen. Was ihr uns erzählt, hängt jeden Montag an der Tafel, ohne Namen.",
      },
      {
        question: "Bekomme ich etwas zurück, wenn es nicht passt?",
        answer:
          "Innerhalb von 30 Tagen, mit Bon. Angebrochene Farbe können wir leider nicht zurücknehmen.",
      },
    ],
    contact: "Mira Sommer, +43 660 123 45 67, oder einfach am Tisch",
    tone: "red",
  },
  start: ({ record, own, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const statement = String(record?.fields.statement ?? "") || (record?.title ?? "");
    const isFeedback = record?.type === "feedback";
    return {
      language,
      title: isFeedback
        ? language === "de"
          ? "Fragen und Antworten"
          : "Questions and answers"
        : shorten(record?.title ?? "", 60),
      questions: isFeedback
        ? [{ question: shorten(statement, 120), answer: "" }]
        : sections
            .filter(
              ({ title, paragraphs, points }) => title && (paragraphs.length || points.length),
            )
            .slice(0, 30)
            .map(({ title, paragraphs, points }) => ({
              question: shorten(title, 120),
              answer: shorten(
                [
                  ...paragraphs,
                  ...points.map((point) => (/[.!?]$/.test(point) ? point : `${point}.`)),
                ].join(" "),
                700,
              ),
            })),
      contact: shorten([own.email, own.phone].filter(Boolean).join(", "), 100),
      tone: "red",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { title, lead, questions, contact, tone } = config;
    return (
      <Pages tone="white" running={title}>
        <Area
          tone={tone}
          style={{
            marginHorizontal: -mm(24),
            marginTop: -8,
            marginBottom: 20,
            paddingHorizontal: mm(24),
            paddingVertical: 24,
          }}
        >
          <Row style={{ gap: 20, alignItems: "center" }}>
            <Box style={{ flex: 1 }}>
              <Headline size={sizeFor(title, 40, 38)}>{title}</Headline>
              <Lead size={13.5}>{lead}</Lead>
            </Box>
            <Mark />
          </Row>
        </Area>
        {questions.map(({ question, answer }, index) => (
          <Box key={String(index)} together>
            {index > 0 && <Rule />}
            <Row style={{ gap: 22, paddingTop: 12, paddingBottom: 14 }}>
              <Headline size={16} style={{ width: 176 }}>
                {question}
              </Headline>
              <Box style={{ flex: 1 }}>
                <Body size={11.5}>{answer}</Body>
              </Box>
            </Row>
          </Box>
        ))}
        {contact && (
          <Box together>
            <Rule thick style={{ marginTop: 6, marginBottom: 10 }} />
            <Caption size={9.5}>
              {`**${t("Noch etwas offen?", "Anything else?")}** ${contact}`}
            </Caption>
          </Box>
        )}
      </Pages>
    );
  },
});

function Mark() {
  const { accent } = useTone();
  return (
    <Headline
      size={170}
      style={{ color: accent, lineHeight: 0.86, marginTop: -16, marginBottom: 6 }}
    >
      ?
    </Headline>
  );
}
