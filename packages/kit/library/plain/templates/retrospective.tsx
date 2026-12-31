import { Heading, Note, Points, Sheet, Table } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  mix,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  on: day({ en: "Day", de: "Tag" }),
  who: line({ en: "Who was there", de: "Wer dabei war" }, { max: 200 }),
  before: list(
    { en: "Tried since last time", de: "Seit dem letzten Mal ausprobiert" },
    group(
      { en: "Resolution", de: "Vorsatz" },
      {
        text: line({ en: "What", de: "Was" }, { max: 160 }),
        done: flag({ en: "Done", de: "Gemacht" }),
      },
    ),
    { max: 8 },
  ),
  fields: list(
    { en: "Areas", de: "Felder" },
    group(
      { en: "Area", de: "Feld" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 50 }),
        color: choice(
          { en: "Colour", de: "Farbe" },
          {
            green: { en: "Green", de: "Grün" },
            red: { en: "Red", de: "Rot" },
            blue: { en: "Blue", de: "Blau" },
            yellow: { en: "Yellow", de: "Gelb" },
          },
        ),
        points: list(
          { en: "Notes", de: "Zettel" },
          text({ en: "Note", de: "Zettel" }, { max: 140 }),
          { max: 8 },
        ),
      },
    ),
    { max: 6 },
  ),
  insight: text({ en: "The most important thing", de: "Das Wichtigste" }, { max: 400 }),
  actions: list(
    { en: "What we change", de: "Was wir ändern" },
    group(
      { en: "Resolution", de: "Vorsatz" },
      {
        text: line({ en: "What", de: "Was" }, { max: 160 }),
        who: line({ en: "Who", de: "Wer" }, { max: 50 }),
        until: day({ en: "Until", de: "Bis" }),
      },
    ),
    { max: 12 },
  ),
});

export default defineTemplate({
  name: { en: "Retrospective", de: "Retrospektive" },
  description: {
    en: "What went well, what did not, and what the team changes until next time.",
    de: "Was gut lief, was nicht, und was das Team bis zum nächsten Mal ändert.",
  },
  records: ["meeting", "project"],
  config,
  example: {
    language: "de",
    title: "Rückblick auf die Gespräche am Hafen",
    on: "2026-04-14",
    who: "Mira Sommer, Jonas Falk, Aylin Berger",
    before: [
      { text: "Jeden Freitag die Notizen der Woche teilen", done: true },
      { text: "Besprechungen auf 25 Minuten kürzen", done: false },
    ],
    fields: [
      {
        title: "Lief gut",
        color: "green",
        points: [
          "Zu zweit fragen: Eine redet, einer schreibt mit",
          "Menschen hatten mehr Zeit als gedacht",
          "Der Leitfaden passte auf eine Seite",
        ],
      },
      {
        title: "Lief nicht gut",
        color: "red",
        points: ["Samstage waren zu voll für lange Gespräche", "Aufnahmen lagen an drei Orten"],
      },
      {
        title: "Haben wir gelernt",
        color: "blue",
        points: [
          "Die beste Frage kommt nach der letzten",
          "Vormittags erreicht man andere als abends",
        ],
      },
      {
        title: "Probieren wir aus",
        color: "yellow",
        points: ["Kurze Gespräche an der Kassa", "Zitate sofort in unite eintragen"],
      },
    ],
    insight:
      "Wir brauchen nicht mehr Gespräche, sondern **mehr Zeit direkt danach**, um sie festzuhalten.",
    actions: [
      {
        text: "Nach jedem Gespräch 15 Minuten im Kalender frei halten",
        who: "Aylin",
        until: "2026-04-20",
      },
      { text: "Ein Ort für alle Aufnahmen", who: "Jonas", until: "2026-04-17" },
    ],
  },
  start: ({ language, record }) => {
    const names =
      language === "de"
        ? ["Lief gut", "Lief nicht gut", "Haben wir gelernt", "Probieren wir aus"]
        : ["Went well", "Did not go well", "We learned", "We try"];
    const found = sectionsOf(record?.text ?? [])
      .filter(({ title, points }) => title && points.length)
      .slice(0, 4);
    const colors = ["green", "red", "blue", "yellow"] as const;
    return {
      language,
      title: (record?.title ?? "").slice(0, 90),
      on: String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10),
      who: shorten((record?.people ?? []).map(({ name }) => name).join(", "), 200),
      fields: colors
        .map((color, index) => ({
          title: shorten(found[index]?.title ?? (found.length ? "" : (names[index] ?? "")), 50),
          color: found.length ? ("blue" as const) : color,
          points: (found[index]?.points ?? []).slice(0, 8).map((point) => shorten(point, 140)),
        }))
        .filter(({ title }) => title),
    };
  },
  component: ({ config }) => <Retrospective {...config} />,
});

const inks = { green: "#1b6e3c", red: "#b3261e", blue: "#2350b8", yellow: "#8a5300" };

function Retrospective({
  title,
  on,
  who,
  before,
  fields,
  insight,
  actions,
}: z.output<typeof config>) {
  const { t, day } = useAsset();
  const pairs = fields.flatMap((_, index) => (index % 2 ? [] : [fields.slice(index, index + 2)]));
  return (
    <Sheet
      kicker={t("Retrospektive", "Retrospective")}
      title={title}
      lead={[on && day(on, "long"), who].filter(Boolean).join(" · ")}
    >
      {before.length > 0 && (
        <Heading level={2}>
          {t("Seit dem letzten Mal ausprobiert", "Tried since last time")}
        </Heading>
      )}
      <Points kind="check" items={before} />
      {pairs.map((pair, index) => (
        <Row key={String(index)} together style={{ gap: 12, marginTop: 12 }}>
          {pair.map(({ title, color, points }, at) => (
            <Box
              key={String(at)}
              style={{
                flex: 1,
                minHeight: 120,
                borderRadius: 6,
                padding: 12,
                backgroundColor: mix(inks[color], "#ffffff", 0.94),
              }}
            >
              <Text
                style={{ fontSize: 11.5, fontWeight: 600, color: inks[color], marginBottom: 7 }}
              >
                {title}
              </Text>
              {points.filter(Boolean).map((words, place) => (
                <Text
                  key={String(place)}
                  style={{
                    backgroundColor: "#ffffff",
                    borderRadius: 3,
                    paddingVertical: 5,
                    paddingHorizontal: 8,
                    marginBottom: 5,
                    fontSize: 8.8,
                    lineHeight: 1.4,
                  }}
                >
                  {words}
                </Text>
              ))}
            </Box>
          ))}
          {pair.length < 2 && <Box style={{ flex: 1 }} />}
        </Row>
      ))}
      {insight && (
        <Box style={{ marginTop: 10 }}>
          <Note title={t("Das Wichtigste", "The most important thing")}>{insight}</Note>
        </Box>
      )}
      {actions.length > 0 && <Heading>{t("Was wir ändern", "What we change")}</Heading>}
      {actions.length > 0 && (
        <Table
          columns={[
            { title: t("Was", "What") },
            { title: t("Wer", "Who"), width: 90 },
            { title: t("Bis", "Until"), width: 66 },
          ]}
          rows={actions.map(({ text, who, until }) => [text, who, until && day(until)])}
        />
      )}
    </Sheet>
  );
}
