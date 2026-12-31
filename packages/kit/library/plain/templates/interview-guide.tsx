import { Blank, GREY, Heading, Note, Points, Sheet, useColors } from "@unite/design";
import {
  Box,
  defineTemplate,
  flag,
  group,
  Inline,
  language,
  line,
  list,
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
    text: text({ en: "Question", de: "Frage" }, { max: 240 }),
    more: list(
      { en: "Follow-ups", de: "Nachfragen" },
      line({ en: "Follow-up", de: "Nachfrage" }, { max: 140 }),
      { max: 6 },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  goal: text({ en: "What we want to find out", de: "Was wir herausfinden wollen" }, { max: 500 }),
  who: line({ en: "Whom we talk to", de: "Mit wem wir sprechen" }, { max: 90 }),
  how: line({ en: "Where and how", de: "Wo und wie" }, { max: 60 }),
  before: list(
    { en: "To say at the beginning", de: "Zu Beginn sagen" },
    text({ en: "Entry", de: "Punkt" }, { max: 200 }),
    { max: 8 },
  ),
  blocks: list(
    { en: "Blocks", de: "Blöcke" },
    group(
      { en: "Block", de: "Block" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 80 }),
        minutes: number({ en: "Minutes", de: "Minuten" }, { min: 0, max: 240 }),
        hint: line(
          { en: "Hint for whoever asks", de: "Hinweis für die, die fragen" },
          { max: 160 },
        ),
        questions: list({ en: "Questions", de: "Fragen" }, question, { max: 15 }),
      },
    ),
    { max: 12 },
  ),
  end: list(
    { en: "At the end", de: "Zum Schluss" },
    text({ en: "Entry", de: "Punkt" }, { max: 200 }),
    { max: 8 },
  ),
  room: flag(
    { en: "Room for notes", de: "Platz für Notizen" },
    {
      hint: {
        en: "Lines below each question, to print it",
        de: "Linien unter jeder Frage, zum Ausdrucken",
      },
    },
  ),
});

export default defineTemplate({
  name: { en: "Interview guide", de: "Interviewleitfaden" },
  description: {
    en: "The questions for a conversation, in blocks with minutes and follow-ups, with what has to be said before.",
    de: "Die Fragen für ein Gespräch, in Blöcken mit Minuten und Nachfragen, und was vorher zu sagen ist.",
  },
  records: ["document", "project"],
  config,
  example: {
    language: "de",
    title: "Warum Menschen am Hafen einkaufen",
    goal: "Wir wollen verstehen, was jemanden **ein zweites Mal** kommen lässt. Wir fragen nach dem letzten Mal, nicht nach dem, was sein könnte.",
    who: "Menschen, die in den letzten drei Monaten hier waren",
    how: "Vor Ort, zu zweit",
    before: [
      "Danke, dass Sie sich Zeit nehmen. Es gibt keine falschen Antworten.",
      "Wir nehmen das Gespräch auf, um nichts zu vergessen. Ist das in Ordnung?",
      "Sie können jederzeit aufhören oder eine Frage auslassen.",
    ],
    blocks: [
      {
        title: "Zum Warmwerden",
        minutes: 3,
        hint: "Kurz halten. Es geht nur darum, ins Reden zu kommen.",
        questions: [{ text: "Was hat Sie heute hierhergeführt?", more: [] }],
      },
      {
        title: "Der letzte Besuch",
        minutes: 8,
        hint: "",
        questions: [
          {
            text: "Erzählen Sie von Ihrem letzten Besuch bei uns. Wie ist er abgelaufen?",
            more: ["Was war davor?", "Mit wem haben Sie gesprochen?"],
          },
          {
            text: "Gab es einen Moment, in dem Sie fast wieder gegangen wären?",
            more: ["Was hat Sie gehalten?"],
          },
        ],
      },
      {
        title: "Wiederkommen",
        minutes: 7,
        hint: "Pausen aushalten. Das Wichtigste kommt oft nach der ersten Antwort.",
        questions: [
          {
            text: "Wann haben Sie beschlossen, noch einmal zu kommen?",
            more: ["Woran haben Sie das gemerkt?", "Was wäre die Alternative gewesen?"],
          },
          { text: "Woher wussten Sie, wann offen ist?", more: ["Wo haben Sie nachgesehen?"] },
        ],
      },
    ],
    end: [
      "Was habe ich nicht gefragt, was wichtig gewesen wäre?",
      "Wen sollten wir noch fragen?",
      "Bedanken und das kleine Geschenk nicht vergessen.",
    ],
    room: false,
  },
  start: ({ language, record }) => {
    const sections = sectionsOf(record?.text ?? []);
    const asked = (words: string) => ({ text: shorten(words, 240), more: [] });
    const blocks = sections
      .map(({ title, points, paragraphs }) => ({
        title: shorten(title, 80),
        minutes: 0,
        hint: "",
        questions: [...paragraphs, ...points]
          .filter((words) => words.endsWith("?"))
          .slice(0, 15)
          .map(asked),
      }))
      .filter(({ questions }) => questions.length);
    return {
      language,
      title: (record?.title ?? "").slice(0, 90),
      goal: shorten(sections[0]?.paragraphs[0] ?? "", 500),
      before:
        language === "de"
          ? [
              "Danke, dass Sie sich Zeit nehmen. Es gibt keine falschen Antworten.",
              "Dürfen wir das Gespräch aufnehmen?",
              "Sie können jederzeit aufhören oder eine Frage auslassen.",
            ]
          : [
              "Thank you for your time. There are no wrong answers.",
              "May we record the conversation?",
              "You can stop at any time, or skip a question.",
            ],
      blocks: blocks.length
        ? blocks.slice(0, 12)
        : [
            {
              title: language === "de" ? "Zum Warmwerden" : "Warming up",
              minutes: 5,
              hint: "",
              questions: [],
            },
          ],
      room: true,
    };
  },
  component: ({ config }) => <Guide {...config} />,
});

function Guide({ title, goal, who, how, before, blocks, end, room }: z.output<typeof config>) {
  const { t } = useAsset();
  const { accent } = useColors();
  const total = blocks.reduce((sum, { minutes }) => sum + minutes, 0);
  let count = 0;
  return (
    <Sheet
      kicker={t("Interviewleitfaden", "Interview guide")}
      title={title}
      facts={[
        [t("Mit wem", "With whom"), who],
        [t("Wo und wie", "Where and how"), how],
        [t("Dauer", "Length"), total > 0 && t(`etwa ${total} Minuten`, `about ${total} minutes`)],
      ]}
    >
      {goal && (
        <Note title={t("Was wir herausfinden wollen", "What we want to find out")}>{goal}</Note>
      )}
      {before.some(Boolean) && <Heading>{t("Zu Beginn sagen", "To say at the beginning")}</Heading>}
      <Points kind="check" items={before} />
      {blocks.map(({ title, minutes, hint, questions }, index) => (
        <Box key={String(index)}>
          <Heading>
            {title}
            {minutes > 0 && (
              <Text style={{ fontWeight: 400, color: GREY }}>{`   ${minutes} min`}</Text>
            )}
          </Heading>
          {hint && (
            <Text style={{ fontStyle: "italic", color: GREY, marginBottom: 5 }}>{hint}</Text>
          )}
          {questions
            .filter(({ text }) => text.trim())
            .map(({ text, more }, at) => {
              count += 1;
              return (
                <Row key={String(at)} together style={{ gap: 10, marginTop: 5, marginBottom: 6 }}>
                  <Text
                    style={{
                      width: 20,
                      fontSize: 11.5,
                      lineHeight: 1.4,
                      fontWeight: 700,
                      color: accent,
                    }}
                  >
                    {count}
                  </Text>
                  <Box style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, lineHeight: 1.4, fontWeight: 500 }}>
                      <Inline>{text}</Inline>
                    </Text>
                    {more.filter(Boolean).map((words, place) => (
                      <Text
                        key={String(place)}
                        style={{ color: GREY, marginTop: 2 }}
                      >{`–  ${words}`}</Text>
                    ))}
                    {room && <Blank label="" lines={3} />}
                  </Box>
                </Row>
              );
            })}
        </Box>
      ))}
      {end.some(Boolean) && <Heading>{t("Zum Schluss", "At the end")}</Heading>}
      <Points kind="check" items={end} />
    </Sheet>
  );
}
