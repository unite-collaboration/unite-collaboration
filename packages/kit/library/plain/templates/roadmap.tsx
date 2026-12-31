import { GREY, LINE, Sheet, Small, useColors } from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  language,
  line,
  list,
  mix,
  onColor,
  Path,
  Row,
  Svg,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const item = group(
  { en: "Entry", de: "Vorhaben" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 36 }),
    note: line({ en: "In short", de: "Kurz gesagt" }, { max: 30 }),
    state: choice(
      { en: "Status", de: "Stand" },
      {
        planned: { en: "Planned", de: "Geplant" },
        running: { en: "Running", de: "Läuft" },
        done: { en: "Done", de: "Fertig" },
      },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  lead: text({ en: "Where it leads", de: "Wohin es führt" }, { max: 100 }),
  steps: list(
    { en: "Periods", de: "Zeiträume" },
    group(
      { en: "Period", de: "Zeitraum" },
      {
        title: line(
          { en: "Title", de: "Titel" },
          { max: 22, hint: { en: "Such as Q1 or Now", de: "Etwa Q1 oder Jetzt" } },
        ),
        aim: line({ en: "What it is about", de: "Worum es geht" }, { max: 45 }),
        items: list({ en: "Entries", de: "Vorhaben" }, item, { max: 4 }),
      },
    ),
    { max: 4 },
  ),
  note: line({ en: "Below", de: "Darunter" }, { max: 110 }),
});

export default defineTemplate({
  name: { en: "Roadmap", de: "Roadmap" },
  description: {
    en: "What comes when, in up to four periods on one page across.",
    de: "Was wann kommt, in bis zu vier Zeiträumen auf einer Seite im Querformat.",
  },
  records: ["goal", "project"],
  config,
  example: {
    language: "de",
    title: "Mehr Menschen kommen ein zweites Mal",
    lead: "Bis Jahresende sollen 30 % binnen drei Monaten wiederkommen. Heute sind es 18 %.",
    steps: [
      {
        title: "Frühling",
        aim: "Verstehen, warum Menschen wiederkommen",
        items: [
          {
            title: "24 Gespräche vor Ort",
            note: "Auch an Samstagen",
            state: "done",
          },
          {
            title: "Einheitliche Öffnungszeiten",
            note: "Tür, Website, Kartendienste",
            state: "done",
          },
        ],
      },
      {
        title: "Sommer",
        aim: "Beratung sichtbar machen",
        items: [
          { title: "Tafel am Eingang", note: "Emaille, beidseitig", state: "running" },
          { title: "Tisch für Beratung", note: "Am Fenster, mit zwei Stühlen", state: "running" },
          { title: "Termine im Netz buchen", note: "In zwei Schritten", state: "planned" },
        ],
      },
      {
        title: "Herbst",
        aim: "Am zweiten Standort dasselbe",
        items: [
          {
            title: "Eröffnung am Bahnhof",
            note: "Gleiche Zeiten, gleiche Tafel",
            state: "planned",
          },
          { title: "Schulung für das Team", note: "Ein halber Tag für alle", state: "planned" },
        ],
      },
      {
        title: "Winter",
        aim: "Nachfragen, was sich geändert hat",
        items: [
          { title: "Zweite Befragung", note: "Dieselben Fragen wie im März", state: "planned" },
        ],
      },
    ],
    note: "Was weiter weg ist, ist weniger sicher. Wir sehen den Plan alle drei Monate an.",
  },
  start: ({ language, record }) => ({
    language,
    title: shorten(record?.title ?? "", 60),
    lead: shorten(String(record?.fields.summary || record?.fields.measuredBy || ""), 100),
    steps: (language === "de" ? ["Jetzt", "Danach", "Später"] : ["Now", "Next", "Later"]).map(
      (title, index) => ({
        title,
        aim: "",
        items: (record?.tasks ?? [])
          .filter(({ isDone }) => (isDone ? index === 0 : index === 1))
          .slice(0, 4)
          .map((task) => ({
            title: shorten(task.title, 36),
            note: task.assignee.slice(0, 30),
            state: task.isDone ? ("done" as const) : ("planned" as const),
          })),
      }),
    ),
  }),
  component: ({ config }) => <Roadmap {...config} />,
});

function Roadmap({ title, lead, steps, note }: z.output<typeof config>) {
  const { t } = useAsset();
  const { color, accent } = useColors();
  // The page is 728 points wide between its edges.
  const width = (728 - 6 * (steps.length - 1)) / Math.max(1, steps.length);
  const states = {
    running: t("Läuft", "Running"),
    done: t("Fertig", "Done"),
  };
  return (
    <Sheet orientation="landscape" single kicker="Roadmap" title={title} lead={lead}>
      <Row style={{ gap: 6 }}>
        {steps.map(({ title, aim, items }, index) => {
          // The further away, the paler.
          const ground = mix(color, "#ffffff", index * 0.24);
          return (
            <Box key={String(index)} style={{ flex: 1 }}>
              <Box style={{ height: 28, justifyContent: "center", paddingLeft: index ? 20 : 12 }}>
                <Svg
                  viewBox={`0 0 ${width} 28`}
                  width="100%"
                  height={28}
                  style={{ position: "absolute", top: 0, left: 0 }}
                >
                  <Path
                    d={`M0 0H${width - 12}L${width} 14L${width - 12} 28H0${index ? "L12 14" : ""}Z`}
                    fill={ground}
                  />
                </Svg>
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    lineHeight: 1.2,
                    color: onColor(ground),
                  }}
                >
                  {title}
                </Text>
              </Box>
              <Box style={{ paddingRight: 8, paddingTop: 7 }}>
                {aim && (
                  <Text
                    style={{
                      fontSize: 9.5,
                      fontWeight: 600,
                      lineHeight: 1.4,
                      minHeight: 27,
                      marginBottom: 7,
                    }}
                  >
                    {aim}
                  </Text>
                )}
                {items.map(({ title, note, state }, at) => (
                  <Box
                    key={String(at)}
                    style={{
                      borderWidth: 0.7,
                      borderColor: LINE,
                      borderRadius: 5,
                      borderLeftWidth: 2.5,
                      borderLeftColor: state === "planned" ? LINE : accent,
                      paddingVertical: 4.5,
                      paddingHorizontal: 9,
                      marginBottom: 5,
                    }}
                  >
                    <Text style={{ fontSize: 9.5, fontWeight: 500, lineHeight: 1.35 }}>
                      {title}
                    </Text>
                    {(note || state !== "planned") && (
                      <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY }}>
                        {state !== "planned" && (
                          <Text style={{ fontWeight: 600, color: accent }}>{states[state]}</Text>
                        )}
                        {state !== "planned" && note ? ` · ${note}` : note}
                      </Text>
                    )}
                  </Box>
                ))}
              </Box>
            </Box>
          );
        })}
      </Row>
      {note && <Small style={{ marginTop: 5 }}>{note}</Small>}
    </Sheet>
  );
}
