import {
  Columns,
  Facts,
  GREY,
  Heading,
  INK,
  LINE,
  P,
  Points,
  Sheet,
  Small,
  Status,
  useColors,
} from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  flag,
  group,
  Inline,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const entries = (en: string, de: string, max: number) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 130 }), { max });
const config = z.strictObject({
  language: language(),
  question: line({ en: "What had to be decided", de: "Was zu entscheiden war" }, { max: 120 }),
  status: choice(
    { en: "Status", de: "Stand" },
    {
      proposed: { en: "Proposed", de: "Vorgeschlagen" },
      decided: { en: "Decided", de: "Entschieden" },
      replaced: { en: "Replaced", de: "Ersetzt" },
    },
  ),
  on: day({ en: "Decided on", de: "Entschieden am" }),
  who: line({ en: "Decided by", de: "Entschieden von" }, { max: 120 }),
  reviewOn: day({ en: "Look at it again on", de: "Wieder ansehen am" }),
  decision: text({ en: "The decision", de: "Die Entscheidung" }, { max: 500 }),
  context: text({ en: "Background", de: "Hintergrund" }, { max: 1_500 }),
  options: list(
    { en: "Options", de: "Möglichkeiten" },
    group(
      { en: "Option", de: "Möglichkeit" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 80 }),
        text: text({ en: "In short", de: "Kurz gesagt" }, { max: 300 }),
        pros: entries("Speaks for it", "Spricht dafür", 4),
        cons: entries("Speaks against it", "Spricht dagegen", 4),
        chosen: flag({ en: "This one it is", de: "Diese ist es" }),
      },
    ),
    { max: 6 },
  ),
  reasons: text({ en: "Why", de: "Warum" }, { max: 1_500 }),
  results: entries("What follows from it", "Was daraus folgt", 10),
});

export default defineTemplate({
  name: { en: "Decision", de: "Entscheidung" },
  description: {
    en: "One decision with its reasons and what else was possible, so that nobody has to ask again in a year.",
    de: "Eine Entscheidung mit ihren Gründen und den Alternativen, damit in einem Jahr niemand noch einmal fragen muss.",
  },
  records: ["document", "meeting"],
  config,
  example: {
    language: "de",
    question: "Wie zeigen wir am Eingang, wann offen ist?",
    status: "decided",
    on: "2026-04-02",
    who: "Mira Sommer, Jonas Falk",
    reviewOn: "2026-10-01",
    decision:
      "Eine **Tafel aus Emaille** neben der Tür, mit denselben Zeiten wie auf der Website. Ausnahmen kommen auf einen Aufsteller.",
    context:
      "In 9 von 24 Gesprächen ging es um die Öffnungszeiten. An der Tür, auf der Website und in den Kartendiensten stehen heute drei verschiedene Angaben, vor allem für den Samstag.",
    options: [
      {
        title: "Tafel aus Emaille",
        text: "Fest neben der Tür, beidseitig lesbar.",
        pros: ["Hält Jahre, auch bei Regen", "Passt zum Haus"],
        cons: ["Neue Zeiten brauchen eine neue Tafel"],
        chosen: true,
      },
      {
        title: "Bildschirm im Fenster",
        text: "Zeigt Zeiten und Aktionen, gesteuert vom Büro aus.",
        pros: ["In einer Minute geändert"],
        cons: ["In der Sonne kaum zu lesen", "Laufende Kosten"],
        chosen: false,
      },
    ],
    reasons:
      "Die Zeiten ändern sich höchstens einmal im Jahr. Dafür lohnt sich kein Gerät, das gewartet werden muss.",
    results: [
      "Zeiten für das ganze Jahr festlegen, auch für die Feiertage",
      "Angaben im Netz am selben Tag ändern",
      "Aufsteller für Ausnahmen besorgen",
    ],
  },
  start: ({ language, record }) => ({
    language,
    status: "proposed",
    question: (record?.title ?? "").slice(0, 120),
    context: shorten(sectionsOf(record?.text ?? [])[0]?.paragraphs.join(" ") ?? "", 1_500),
  }),
  component: ({ config }) => <Decision {...config} />,
});

const signs = { "+": "#1b6e3c", "–": "#b3261e" };
const Signed = ({ sign, items }: { sign: keyof typeof signs; items: string[] }) =>
  items.filter(Boolean).map((words, index) => (
    <Row key={String(index)} style={{ gap: 6, marginTop: 3 }}>
      <Text style={{ width: 9, fontWeight: 700, color: signs[sign] }}>{sign}</Text>
      <Text style={{ flex: 1, fontSize: 8.8 }}>
        <Inline>{words}</Inline>
      </Text>
    </Row>
  ));

function Decision(props: z.output<typeof config>) {
  const { question, status, on, who, reviewOn, decision, context, options, reasons, results } =
    props;
  const { t, day } = useAsset();
  const { accent, pale } = useColors();
  const states = {
    proposed: ["waiting", t("Vorgeschlagen", "Proposed")],
    decided: ["good", t("Entschieden", "Decided")],
    replaced: ["idle", t("Ersetzt", "Replaced")],
  } as const;
  const pairs = options
    .filter((_, index) => index % 2 === 0)
    .map((option, index) => [option, options[index * 2 + 1]] as const);
  return (
    <Sheet kicker={t("Entscheidung", "Decision")} title={question}>
      <Box style={{ marginTop: -6 }}>
        <Status tone={states[status][0]}>{states[status][1]}</Status>
      </Box>
      <Facts
        items={[
          [t("Entschieden am", "Decided on"), on && day(on, "long")],
          [t("Entschieden von", "Decided by"), who],
          [t("Wieder ansehen am", "Look at it again on"), reviewOn && day(reviewOn, "long")],
        ]}
      />
      {decision && (
        <Box
          together
          style={{
            backgroundColor: pale,
            borderRadius: 6,
            paddingVertical: 14,
            paddingHorizontal: 16,
            marginTop: 16,
          }}
        >
          <Text style={{ fontSize: 8, fontWeight: 600, color: accent, marginBottom: 4 }}>
            {t("Wir machen es so", "This is what we do")}
          </Text>
          <Text style={{ fontSize: 11.5, lineHeight: 1.5 }}>
            <Inline>{decision}</Inline>
          </Text>
        </Box>
      )}
      {context && <Heading>{t("Hintergrund", "Background")}</Heading>}
      <P>{context}</P>
      {options.length > 0 && <Heading>{t("Was möglich war", "What was possible")}</Heading>}
      {pairs.map((pair, index) => (
        <Box key={String(index)} together>
          <Columns gap={12}>
            {pair.map((option, at) =>
              option ? (
                <Box
                  key={String(at)}
                  together
                  style={{
                    flexGrow: 1,
                    borderWidth: option.chosen ? 1.2 : 0.7,
                    borderColor: option.chosen ? accent : LINE,
                    borderRadius: 6,
                    padding: 12,
                  }}
                >
                  <Row style={{ justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ flex: 1, fontWeight: 600, color: INK }}>{option.title}</Text>
                    {option.chosen && <Status tone="good">{t("Gewählt", "Chosen")}</Status>}
                  </Row>
                  {option.text && (
                    <Text style={{ fontSize: 8.8, color: GREY, marginTop: 2, marginBottom: 3 }}>
                      <Inline>{option.text}</Inline>
                    </Text>
                  )}
                  <Signed sign="+" items={option.pros} />
                  <Signed sign="–" items={option.cons} />
                </Box>
              ) : (
                <Box key={String(at)} />
              ),
            )}
          </Columns>
        </Box>
      ))}
      {reasons && <Heading>{t("Warum", "Why")}</Heading>}
      <P>{reasons}</P>
      {results.some(Boolean) && <Heading>{t("Was daraus folgt", "What follows from it")}</Heading>}
      <Points items={results} />
      {status === "replaced" && (
        <Small>
          {t("Diese Entscheidung gilt nicht mehr.", "This decision is no longer valid.")}
        </Small>
      )}
    </Sheet>
  );
}
