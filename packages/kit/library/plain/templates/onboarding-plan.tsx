import { Card, Columns, LINE, P, Points, Sheet, Small, useColors } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const phase = group(
  { en: "Phase", de: "Abschnitt" },
  {
    when: line({ en: "When", de: "Wann" }, { max: 24 }),
    title: line({ en: "What it is about", de: "Worum es geht" }, { max: 70 }),
    steps: list(
      { en: "Steps", de: "Schritte" },
      line({ en: "Step", de: "Schritt" }, { max: 140 }),
      { max: 10 },
    ),
  },
);
const helper = group(
  { en: "Person", de: "Person" },
  {
    name: line({ en: "Name", de: "Name" }, { max: 50 }),
    role: line({ en: "What for", de: "Wofür" }, { max: 70 }),
  },
);
const config = z.strictObject({
  language: language(),
  startsOn: day({ en: "First day", de: "Erster Tag" }),
  job: line({ en: "Job", de: "Stelle" }, { max: 60 }),
  welcome: text({ en: "Welcome", de: "Begrüßung" }, { max: 500 }),
  helpers: list({ en: "Who helps", de: "Wer hilft" }, helper, { max: 4 }),
  phases: list({ en: "Phases", de: "Abschnitte" }, phase, { max: 10 }),
});

export default defineTemplate({
  name: { en: "Onboarding plan", de: "Einarbeitungsplan" },
  description: {
    en: "The first weeks of somebody new, step by step to tick off, with the people who help.",
    de: "Die ersten Wochen für jemand Neuen, Schritt für Schritt zum Abhaken, mit den Menschen, die helfen.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    startsOn: "2026-06-01",
    job: "Projektleitung Forschung",
    welcome:
      "Schön, dass du da bist. Dieser Plan ist zum Abhaken gedacht. Lass dir Zeit, und frag lieber einmal zu oft als zu wenig.",
    helpers: [
      { name: "Aylin Berger", role: "für alles rund um deine Projekte" },
      { name: "Jonas Falk", role: "für Technik, Zugänge und den Alltag" },
    ],
    phases: [
      {
        when: "Vor dem Start",
        title: "Alles liegt bereit",
        steps: ["Notebook und Schlüssel sind da", "Zugänge sind eingerichtet"],
      },
      {
        when: "Erster Tag",
        title: "Ankommen",
        steps: [
          "Rundgang und gemeinsames Mittagessen",
          "Notebook einrichten",
          "Alle kurz kennenlernen",
        ],
      },
      {
        when: "Erste Woche",
        title: "Zuschauen",
        steps: [
          "Bei zwei Interviews dabei sein",
          "Die letzten drei Berichte lesen",
          "Freitag: eine halbe Stunde mit Aylin, was ist dir aufgefallen?",
        ],
      },
      {
        when: "Erster Monat",
        title: "Selbst machen",
        steps: [
          "Einen Leitfaden schreiben",
          "Das erste Interview führen",
          "Ein kleines Projekt übernehmen",
        ],
      },
      {
        when: "Nach drei Monaten",
        title: "Zurückschauen",
        steps: ["Gespräch in beide Richtungen: Was läuft gut, was fehlt noch?"],
      },
    ],
  },
  start: ({ language, today }) => ({
    language,
    startsOn: today,
    phases: (language === "de"
      ? ["Vor dem Start", "Erster Tag", "Erste Woche", "Erster Monat"]
      : ["Before the start", "First day", "First week", "First month"]
    ).map((when) => ({ when, title: "", steps: [] })),
  }),
  component: ({ config }) => <Onboarding {...config} />,
});

function Onboarding({ startsOn, job, welcome, helpers, phases }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const { accent } = useColors();
  const name = record?.contact?.name.split(" ")[0];
  return (
    <Sheet
      kicker={t("Einarbeitungsplan", "Onboarding plan")}
      title={name ? t(`Willkommen, ${name}`, `Welcome, ${name}`) : t("Willkommen", "Welcome")}
      lead={[job, startsOn && `${t("ab", "from")} ${day(startsOn, "full")}`]
        .filter(Boolean)
        .join(", ")}
    >
      <P>{welcome}</P>
      {helpers.length > 0 && (
        <Columns gap={10}>
          {helpers.map(({ name, role }, index) => (
            <Card key={String(index)}>
              <Text style={{ fontWeight: 600 }}>{name}</Text>
              <Small>{role}</Small>
            </Card>
          ))}
        </Columns>
      )}
      <Box style={{ marginTop: 12 }}>
        {phases.map(({ when, title, steps }, index) => (
          <Row key={String(index)} together>
            <Text
              style={{ width: 96, flexShrink: 0, paddingRight: 12, fontWeight: 600, color: accent }}
            >
              {when}
            </Text>
            <Box
              style={{
                flex: 1,
                borderLeftWidth: 1,
                borderColor: LINE,
                paddingLeft: 18,
                paddingBottom: 12,
              }}
            >
              <Box
                style={{
                  position: "absolute",
                  left: -4.5,
                  top: 3.5,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: accent,
                }}
              />
              {title && <Text style={{ fontWeight: 600, marginBottom: 5 }}>{title}</Text>}
              <Points kind="check" items={steps} />
            </Box>
          </Row>
        ))}
      </Box>
    </Sheet>
  );
}
