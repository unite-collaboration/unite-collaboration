import { GREY, Heading, LINE, P, Sheet, Small, Status, Table, useColors } from "@unite/design";
import {
  Box,
  choice,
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

const config = z.strictObject({
  language: language(),
  period: line(
    { en: "Period", de: "Zeitraum" },
    { max: 40, hint: { en: "Such as Q2 2026", de: "Etwa Q2 2026" } },
  ),
  who: line({ en: "Who is responsible", de: "Verantwortlich" }, { max: 60 }),
  why: text({ en: "Why this matters", de: "Warum das zählt" }, { max: 500 }),
  results: list(
    { en: "Key results", de: "Schlüsselergebnisse" },
    group(
      { en: "Key result", de: "Schlüsselergebnis" },
      {
        title: line({ en: "What we measure", de: "Was wir messen" }, { max: 120 }),
        from: number({ en: "At the start", de: "Am Anfang" }),
        now: number({ en: "Now", de: "Jetzt" }),
        goal: number({ en: "Goal", de: "Ziel" }),
        unit: line({ en: "Unit", de: "Einheit" }, { max: 14 }),
        who: line({ en: "Who", de: "Wer" }, { max: 40 }),
        hope: choice(
          { en: "Will we reach it?", de: "Erreichen wir es?" },
          {
            good: { en: "Likely", de: "Wahrscheinlich" },
            waiting: { en: "Uncertain", de: "Unsicher" },
            bad: { en: "Unlikely", de: "Unwahrscheinlich" },
          },
        ),
      },
    ),
    { max: 6 },
  ),
  learned: text({ en: "What we have learned", de: "Was wir gelernt haben" }, { max: 700 }),
});

export default defineTemplate({
  name: { en: "Goal with key results (OKR)", de: "Ziel mit Schlüsselergebnissen (OKR)" },
  description: {
    en: "One goal, how far each of its key results is, and the tasks that lead there.",
    de: "Ein Ziel, wie weit jedes seiner Schlüsselergebnisse ist, und die Aufgaben, die dorthin führen.",
  },
  records: ["goal"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    period: "Q2 2026",
    who: "Mira Sommer",
    why: "Wer ein zweites Mal kommt, kommt meistens noch oft. Ein zweiter Besuch ist mehr wert als drei erste.",
    results: [
      {
        title: "Anteil der Menschen, die binnen drei Monaten wiederkommen",
        from: 18,
        now: 23,
        goal: 30,
        unit: "%",
        who: "Mira Sommer",
        hope: "waiting",
      },

      {
        title: "Anrufe wegen der Öffnungszeiten pro Woche",
        from: 26,
        now: 9,
        goal: 5,
        unit: "",
        who: "Aylin Berger",
        hope: "good",
      },
    ],
    learned: "Seit die Kartendienste stimmen, gehen die Anrufe jede Woche zurück.",
  },
  start: ({ language, record }) => ({
    language,
    results: record?.fields.measuredBy
      ? [
          {
            title: String(record.fields.measuredBy).slice(0, 120).replace(/\s+/g, " "),
            from: 0,
            now: 0,
            goal: 0,
            unit: "",
            who: "",
            hope: "waiting",
          },
        ]
      : [],
  }),
  component: ({ config }) => <Okr {...config} />,
});

/** From 0 to 1, also if less is better. */
const progress = ({ from, now, goal }: { from: number; now: number; goal: number }) =>
  goal === from ? 0 : Math.min(1, Math.max(0, (now - from) / (goal - from)));

function Okr({ period, who, why, results, learned }: z.output<typeof config>) {
  const { record, t, day, number, percent } = useAsset();
  const { color, accent } = useColors();
  if (!record) return null;
  const { fields, tasks } = record;
  const [target, review] = [fields.targetOn, fields.reviewOn].map((each) => String(each ?? ""));
  const all = results.length
    ? results.reduce((sum, each) => sum + progress(each), 0) / results.length
    : 0;
  const says = {
    good: t("Wahrscheinlich", "Likely"),
    waiting: t("Unsicher", "Uncertain"),
    bad: t("Unwahrscheinlich", "Unlikely"),
  };
  const value = (amount: number, unit: string) =>
    [number(amount), unit].filter(Boolean).join("\u00a0");
  return (
    <Sheet
      kicker={[t("Ziel", "Goal"), period].filter(Boolean).join(" · ")}
      title={record.title}
      facts={[
        [t("Verantwortlich", "Responsible"), who],
        [t("Erreicht bis", "Reached by"), target && day(target, "long")],
        [t("Wieder ansehen am", "Look at it again on"), review && day(review, "long")],
      ]}
    >
      <Row together style={{ gap: 24, alignItems: "center", marginBottom: 6 }}>
        {results.length > 0 && (
          <Box style={{ width: 92, height: 92, alignItems: "center", justifyContent: "center" }}>
            <Box style={{ position: "absolute", top: 0, left: 0 }}>
              <Ring values={[all]} total={1} colors={[color]} size={92} width={9} track="#e9e9ed" />
            </Box>
            <Text style={{ fontSize: 18, lineHeight: 1.2, fontWeight: 700 }}>
              {percent(Math.round(all * 100))}
            </Text>
          </Box>
        )}
        <Box style={{ flex: 1 }}>
          {why && (
            <Text style={{ fontWeight: 600, color: accent, marginBottom: 2 }}>
              {t("Warum das zählt", "Why this matters")}
            </Text>
          )}
          <P>{why}</P>
        </Box>
      </Row>
      {results.length > 0 && <Heading>{t("Woran wir es messen", "How we measure it")}</Heading>}
      {results.map((each, index) => (
        <Box
          key={String(index)}
          together
          style={{
            borderTopWidth: index ? 0.6 : 0,
            borderColor: LINE,
            paddingTop: 11,
            paddingBottom: 13,
          }}
        >
          <Row style={{ gap: 12, marginBottom: 8 }}>
            <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 1.4, fontWeight: 600 }}>
              {each.title}
            </Text>
            <Text style={{ fontSize: 18, lineHeight: 1.1, fontWeight: 700, textAlign: "right" }}>
              {value(each.now, each.unit)}
            </Text>
          </Row>
          <Box style={{ height: 8, borderRadius: 4, backgroundColor: "#e9e9ed" }}>
            <Box
              style={{
                height: 8,
                borderRadius: 4,
                width: `${Math.round(progress(each) * 100)}%`,
                backgroundColor: color,
              }}
            />
          </Box>
          <Row style={{ justifyContent: "space-between", marginTop: 6 }}>
            <Small>{`${t("Anfang", "Start")} ${value(each.from, each.unit)}`}</Small>
            <Row style={{ alignItems: "center", gap: 8 }}>
              <Status tone={each.hope}>{says[each.hope]}</Status>
              {each.who && <Text style={{ color: GREY }}>{each.who}</Text>}
            </Row>
            <Small>{`${t("Ziel", "Goal")} ${value(each.goal, each.unit)}`}</Small>
          </Row>
        </Box>
      ))}
      {learned && <Heading level={2}>{t("Was wir gelernt haben", "What we have learned")}</Heading>}
      <P>{learned}</P>
      {tasks.length > 0 && <Heading>{t("Was wir dafür tun", "What we do for it")}</Heading>}
      {tasks.length > 0 && (
        <Table
          columns={[
            { title: t("Aufgabe", "Task") },
            { title: t("Wer", "Who"), width: 100 },
            { title: t("Bis", "Until"), width: 66 },
            { title: t("Stand", "Status"), width: 54 },
          ]}
          rows={tasks.map(({ title, assignee, dueOn, isDone }) => [
            title,
            assignee,
            dueOn && day(dueOn),
            <Status key="status" tone={isDone ? "good" : "idle"}>
              {isDone ? t("Erledigt", "Done") : t("Offen", "Open")}
            </Status>,
          ])}
        />
      )}
    </Sheet>
  );
}
