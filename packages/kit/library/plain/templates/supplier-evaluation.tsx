import { Card, Columns, GREY, P, Points, Sheet, Small, Status, useColors } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  number,
  Ring,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const criterion = group(
  { en: "Criterion", de: "Kriterium" },
  {
    title: line({ en: "What", de: "Was" }, { max: 60 }),
    points: number({ en: "Points from 1 to 5", de: "Punkte von 1 bis 5" }, { min: 0, max: 5 }),
    weight: number({ en: "Weight from 1 to 3", de: "Gewicht von 1 bis 3" }, { min: 1, max: 3 }),
    note: line({ en: "Why", de: "Warum" }, { max: 120 }),
  },
);
const entry = line({ en: "Entry", de: "Punkt" }, { max: 100 });
const config = z.strictObject({
  language: language(),
  day: day({ en: "Date", de: "Datum" }),
  person: line({ en: "Evaluated by", de: "Bewertet von" }, { max: 60 }),
  supplies: line({ en: "What we buy there", de: "Was wir dort kaufen" }, { max: 100 }),
  criteria: list({ en: "Criteria", de: "Kriterien" }, criterion, { max: 12 }),
  good: list({ en: "What is good", de: "Was gut ist" }, entry, { max: 6 }),
  bad: list({ en: "What is missing", de: "Was fehlt" }, entry, { max: 6 }),
  verdict: choice(
    { en: "Decision", de: "Entscheidung" },
    {
      keep: { en: "Go on", de: "Weiter so" },
      talk: { en: "Talk to them", de: "Gespräch suchen" },
      leave: { en: "Look for others", de: "Andere suchen" },
    },
  ),
  next: text({ en: "What comes next", de: "Wie es weitergeht" }, { max: 500 }),
});

export default defineTemplate({
  name: { en: "Supplier evaluation", de: "Lieferantenbewertung" },
  description: {
    en: "How good a supplier is, by criteria with points and weights, and what follows from it.",
    de: "Wie gut ein Lieferant ist, nach Kriterien mit Punkten und Gewicht, und was daraus folgt.",
  },
  records: ["company"],
  config,
  example: {
    language: "de",
    day: "2026-05-12",
    person: "Jonas Falk",
    supplies: "Ausstellungsraum, Möbel und Druck",
    criteria: [
      { title: "Qualität", points: 5, weight: 3, note: "keine Mängel in zwölf Monaten" },
      {
        title: "Pünktlichkeit",
        points: 3,
        weight: 3,
        note: "zwei von acht Lieferungen kamen später",
      },
      {
        title: "Preis",
        points: 4,
        weight: 2,
        note: "etwas über dem Durchschnitt, dafür ohne Extras",
      },
      { title: "Erreichbarkeit", points: 4, weight: 1, note: "Antwort meist am selben Tag" },
      { title: "Umwelt", points: 2, weight: 1, note: "viel Verpackung, kein Rücknahmesystem" },
    ],
    good: ["Denkt mit und warnt rechtzeitig", "Eine feste Ansprechperson"],
    bad: ["Verlässliche Termine im Dezember", "Weniger Verpackung"],
    verdict: "talk",
    next: "Im Juni sprechen wir mit Mira Sommer über feste Liefertage und bewerten nach drei Monaten noch einmal.",
  },
  start: ({ language, today }) => ({
    language,
    day: today,
    verdict: "keep",
    criteria: (language === "de"
      ? ["Qualität", "Pünktlichkeit", "Preis", "Erreichbarkeit"]
      : ["Quality", "Punctuality", "Price", "Availability"]
    ).map((title) => ({ title, points: 0, weight: 1, note: "" })),
  }),
  component: ({ config }) => <Evaluation {...config} />,
});

function Evaluation(props: z.output<typeof config>) {
  const { person, supplies, good, bad, verdict, next } = props;
  const { record, t, day, number } = useAsset();
  const { accent } = useColors();
  // Whatever has no points yet does not count.
  const rated = props.criteria.filter(({ points }) => points > 0);
  const weights = rated.reduce((sum, { weight }) => sum + weight, 0);
  const score = weights
    ? rated.reduce((sum, { points, weight }) => sum + points * weight, 0) / weights
    : 0;
  const verdicts = {
    keep: <Status tone="good">{t("Weiter so", "Go on")}</Status>,
    talk: <Status tone="waiting">{t("Gespräch suchen", "Talk to them")}</Status>,
    leave: <Status tone="bad">{t("Andere suchen", "Look for others")}</Status>,
  };
  return (
    <Sheet
      kicker={t("Lieferantenbewertung", "Supplier evaluation")}
      title={record?.title ?? t("Lieferant", "Supplier")}
      lead={supplies}
    >
      <Row style={{ gap: 22, alignItems: "center", marginBottom: 14 }}>
        <Box style={{ width: 92, height: 92, justifyContent: "center" }}>
          <Box style={{ position: "absolute", top: 0, left: 0 }}>
            <Ring
              values={[score]}
              total={5}
              colors={[accent]}
              track="#e9e9ed"
              size={92}
              width={9}
            />
          </Box>
          <Text style={{ fontSize: 23, fontWeight: 700, textAlign: "center", lineHeight: 1.25 }}>
            {score ? number(score, 1) : "–"}
          </Text>
          <Text style={{ fontSize: 8, color: GREY, textAlign: "center" }}>
            {t("von 5", "of 5")}
          </Text>
        </Box>
        <Box style={{ flex: 1, gap: 4 }}>
          {verdicts[verdict]}
          <P style={{ marginBottom: 0 }}>{next}</P>
          <Small>{[props.day && day(props.day, "long"), person].filter(Boolean).join(" · ")}</Small>
        </Box>
      </Row>
      {props.criteria.map(({ title, points, weight, note }, index) => (
        <Row
          key={String(index)}
          together
          style={{ gap: 14, paddingVertical: 8, borderTopWidth: 0.6, borderColor: "#dcdce1" }}
        >
          <Box style={{ width: 130, flexShrink: 0 }}>
            <Text style={{ fontWeight: 600 }}>{title}</Text>
            <Small>{`${t("Gewicht", "Weight")} ${number(weight)}`}</Small>
          </Box>
          <Row style={{ width: 90, flexShrink: 0, gap: 4, paddingTop: 2.5 }}>
            {[1, 2, 3, 4, 5].map((step) => (
              <Box
                key={step}
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 5.5,
                  backgroundColor: step <= Math.round(points) ? accent : "#e9e9ed",
                }}
              />
            ))}
          </Row>
          <Text style={{ flex: 1 }}>{note}</Text>
        </Row>
      ))}
      {[...good, ...bad].some(Boolean) && (
        <Box together style={{ marginTop: 12 }}>
          <Columns gap={12}>
            {good.some(Boolean) && (
              <Card title={t("Was gut ist", "What is good")}>
                <Points items={good} />
              </Card>
            )}
            {bad.some(Boolean) && (
              <Card title={t("Was fehlt", "What is missing")}>
                <Points items={bad} />
              </Card>
            )}
          </Columns>
        </Box>
      )}
    </Sheet>
  );
}
