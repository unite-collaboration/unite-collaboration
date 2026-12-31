import {
  Blank,
  Card,
  Columns,
  GREY,
  Heading,
  P,
  Points,
  Sheet,
  Small,
  Table,
  useColors,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  number,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const entries = (en: string, de: string, max: number) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 140 }), { max });
const config = z.strictObject({
  language: language(),
  person: line({ en: "With", de: "Mit" }, { max: 80 }),
  lead: line(
    { en: "And", de: "Und" },
    { max: 80, hint: { en: "Who leads the talk", de: "Wer das Gespräch führt" } },
  ),
  on: day({ en: "Day", de: "Tag" }),
  before: list(
    { en: "Agreed last time", de: "Letztes Mal vereinbart" },
    group(
      { en: "Agreement", de: "Vereinbarung" },
      {
        text: line({ en: "What", de: "Was" }, { max: 160 }),
        done: flag({ en: "Done", de: "Erledigt" }),
      },
    ),
    { max: 8 },
  ),
  feelings: list(
    { en: "How it is going", de: "Wie es läuft" },
    group(
      { en: "Question", de: "Frage" },
      {
        label: line({ en: "What", de: "Was" }, { max: 40 }),
        value: number(
          { en: "From 1 to 5", de: "Von 1 bis 5" },
          {
            min: 0,
            max: 5,
            hint: {
              en: "0 leaves it open, to mark by hand",
              de: "0 lässt es offen, zum Ankreuzen",
            },
          },
        ),
      },
    ),
    { max: 6 },
  ),
  theirs: entries("Their topics", "Themen von ihr oder ihm", 6),
  ours: entries("Topics of who leads", "Themen von der Führungskraft", 6),
  feedback: text(
    { en: "Feedback, both ways", de: "Feedback, in beide Richtungen" },
    { max: 1_200 },
  ),
  goals: text({ en: "Where to go from here", de: "Wohin es gehen soll" }, { max: 1_200 }),
  agreed: list(
    { en: "Agreed today", de: "Heute vereinbart" },
    group(
      { en: "Agreement", de: "Vereinbarung" },
      {
        text: line({ en: "What", de: "Was" }, { max: 160 }),
        who: line({ en: "Who", de: "Wer" }, { max: 40 }),
        until: day({ en: "Until", de: "Bis" }),
      },
    ),
    { max: 10 },
  ),
  room: flag(
    { en: "Lines where something is empty", de: "Linien, wo etwas leer ist" },
    { hint: { en: "To print it and write on it", de: "Zum Ausdrucken und Ausfüllen" } },
  ),
});

export default defineTemplate({
  name: { en: "One-on-one", de: "Vier-Augen-Gespräch" },
  description: {
    en: "A sheet for the regular talk of two people, to prepare it or to fill in by hand.",
    de: "Ein Blatt für das regelmäßige Gespräch zu zweit, zum Vorbereiten oder zum Ausfüllen von Hand.",
  },
  records: ["meeting", "contact"],
  config,
  example: {
    language: "de",
    person: "Jonas Falk",
    lead: "Mira Sommer",
    on: "2026-04-09",
    before: [
      { text: "Leitfaden mit zwei Kolleginnen ausprobieren", done: true },
      { text: "Einen halben Tag pro Woche ohne Termine blocken", done: false },
    ],
    feelings: [
      { label: "Freude an der Arbeit", value: 4 },
      { label: "Klarheit, was wichtig ist", value: 4 },
      { label: "Menge der Arbeit", value: 2 },
      { label: "Zusammenarbeit im Team", value: 5 },
    ],
    theirs: ["Die Auswertung dauert länger als geplant", "Weiterbildung zur Moderation im Herbst"],
    ours: ["Wer die Tafel am Eingang übernimmt", "Urlaub im Juli"],
    feedback: "",
    goals:
      "Jonas möchte Workshops selbst leiten. Der nächste im Mai ist eine gute Gelegenheit, erst gemeinsam, dann allein.",
    agreed: [
      { text: "Zweite Person für die Auswertung suchen", who: "Mira", until: "2026-04-17" },
      { text: "Drei Angebote für die Weiterbildung einholen", who: "Jonas", until: "2026-05-08" },
    ],
    room: true,
  },
  start: ({ language, record, today }) => {
    const isMeeting = record?.type === "meeting";
    const labels =
      language === "de"
        ? [
            "Freude an der Arbeit",
            "Klarheit, was wichtig ist",
            "Menge der Arbeit",
            "Zusammenarbeit im Team",
          ]
        : ["Joy at work", "Clear what matters", "Amount of work", "Working together"];
    return {
      language,
      person: ((isMeeting ? record?.people[0]?.name : record?.title) ?? "").slice(0, 80),
      on: isMeeting
        ? String(record?.fields.startsAt ?? record?.fields.on ?? today).slice(0, 10)
        : today,
      feelings: labels.map((label) => ({ label, value: 0 })),
      room: true,
    };
  },
  component: ({ config }) => <OneOnOne {...config} />,
});

/** Five circles, filled up to the value. */
function Scale({ label, value }: { label: string; value: number }) {
  const { color } = useColors();
  return (
    <Row
      together
      style={{
        width: "50%",
        paddingRight: 24,
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 7,
      }}
    >
      <Text style={{ flex: 1, paddingRight: 8 }}>{label}</Text>
      <Row style={{ gap: 5 }}>
        {[1, 2, 3, 4, 5].map((step) => (
          <Box
            key={step}
            style={{
              width: 11,
              height: 11,
              borderRadius: 5.5,
              borderWidth: 0.9,
              borderColor: step <= value ? color : "#9a9aa4",
              ...(step <= value && { backgroundColor: color }),
            }}
          />
        ))}
      </Row>
    </Row>
  );
}

function OneOnOne({
  person,
  lead,
  on,
  before,
  feelings,
  theirs,
  ours,
  feedback,
  goals,
  agreed,
  room,
}: z.output<typeof config>) {
  const { t, day } = useAsset();
  const topics = [
    [person || t("Deine Themen", "Your topics"), theirs],
    [lead || t("Meine Themen", "My topics"), ours],
  ] as const;
  const words = (title: string, given: string) =>
    (given || room) && (
      <Box>
        <Heading>{title}</Heading>
        {given ? (
          <P>{given}</P>
        ) : (
          <Box style={{ marginTop: -10 }}>
            <Blank label="" lines={3} />
          </Box>
        )}
      </Box>
    );
  return (
    <Sheet
      kicker={t("Vier-Augen-Gespräch", "One-on-one")}
      title={[person, lead].filter(Boolean).join(t(" und ", " and "))}
      lead={on && day(on, "full")}
      footer={t("Vertraulich, nur für diese beiden", "Confidential, only for these two")}
    >
      {before.length > 0 && (
        <Heading level={2}>{t("Letztes Mal vereinbart", "Agreed last time")}</Heading>
      )}
      <Points kind="check" items={before} />
      {feelings.length > 0 && (
        <Row style={{ alignItems: "baseline", gap: 8 }}>
          <Heading level={2}>{t("Wie es läuft", "How it is going")}</Heading>
          <Text style={{ fontSize: 8, color: GREY }}>
            {t("1 gar nicht gut, 5 sehr gut", "1 not at all well, 5 very well")}
          </Text>
        </Row>
      )}
      <Row style={{ flexWrap: "wrap", marginTop: 4 }}>
        {feelings.map((each, index) => (
          <Scale key={String(index)} {...each} />
        ))}
      </Row>
      {(room || theirs.some(Boolean) || ours.some(Boolean)) && (
        <Heading>{t("Worüber wir sprechen", "What we talk about")}</Heading>
      )}
      {(room || theirs.some(Boolean) || ours.some(Boolean)) && (
        <Box together>
          <Columns gap={12}>
            {topics.map(([title, items], index) => (
              <Card key={String(index)} title={title}>
                <Points items={items} />
                {room && <Blank label="" lines={1} />}
              </Card>
            ))}
          </Columns>
        </Box>
      )}
      <Columns gap={20}>
        {words(t("Feedback, in beide Richtungen", "Feedback, both ways"), feedback)}
        {words(t("Wohin es gehen soll", "Where to go from here"), goals)}
      </Columns>
      {agreed.length > 0 && <Heading>{t("Heute vereinbart", "Agreed today")}</Heading>}
      {agreed.length > 0 && (
        <Table
          columns={[
            { title: t("Was", "What") },
            { title: t("Wer", "Who"), width: 90 },
            { title: t("Bis", "Until"), width: 70 },
          ]}
          rows={agreed.map(({ text, who, until }) => [text, who, until && day(until)])}
        />
      )}
      {!agreed.length && room && (
        <Box>
          {words(t("Heute vereinbart", "Agreed today"), "")}
          <Small>{t("Was, wer, bis wann", "What, who, until when")}</Small>
        </Box>
      )}
    </Sheet>
  );
}
