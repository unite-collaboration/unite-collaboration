import {
  Heading,
  INK,
  LINE,
  Note,
  P,
  Schedule,
  Sheet,
  Status,
  Table,
  useColors,
} from "@unite/design";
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

const config = z.strictObject({
  language: language(),
  intro: text({ en: "What it is about", de: "Worum es geht" }, { max: 700 }),
  phases: list(
    { en: "Phases", de: "Phasen" },
    group(
      { en: "Phase", de: "Phase" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 60 }),
        from: day({ en: "From", de: "Von" }),
        until: day({ en: "Until", de: "Bis" }),
        who: line({ en: "Who is responsible", de: "Verantwortlich" }, { max: 60 }),
        result: text({ en: "What is there at the end", de: "Was am Ende da ist" }, { max: 240 }),
      },
    ),
    { max: 14 },
  ),
  milestones: list(
    { en: "Milestones", de: "Meilensteine" },
    group(
      { en: "Milestone", de: "Meilenstein" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 100 }),
        on: day({ en: "Day", de: "Tag" }),
      },
    ),
    { max: 12 },
  ),
  assumptions: text({ en: "What the plan relies on", de: "Worauf der Plan baut" }, { max: 500 }),
});

export default defineTemplate({
  name: { en: "Project plan", de: "Projektplan" },
  description: {
    en: "Phases as bars below months, with results and milestones. The tasks come from the project.",
    de: "Phasen als Balken unter Monaten, mit Ergebnissen und Meilensteinen. Die Aufgaben kommen aus dem Projekt.",
  },
  records: ["project"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    intro:
      "Vier Monate vom ersten Gespräch bis zur Eröffnung. Die Phasen überlappen sich, damit Entwürfe früh im Laden ausprobiert werden können.",
    phases: [
      {
        title: "Zuhören",
        from: "2026-03-02",
        until: "2026-04-10",
        who: "Aylin Berger",
        result: "24 Gespräche, ausgewertet und vorgestellt",
      },
      {
        title: "Entwerfen",
        from: "2026-04-07",
        until: "2026-05-15",
        who: "Jonas Falk",
        result: "Tafel, Aufsteller und Startseite, mit Kundschaft ausprobiert",
      },
      {
        title: "Umsetzen",
        from: "2026-05-11",
        until: "2026-06-19",
        who: "Aylin Berger",
        result: "Alles gedruckt, montiert und online",
      },
      {
        title: "Eröffnen",
        from: "2026-06-22",
        until: "2026-06-30",
        who: "Mira Sommer",
        result: "Ein Samstag, an dem alle Bescheid wissen",
      },
    ],
    milestones: [
      { title: "Ergebnisse vorgestellt", on: "2026-04-10" },
      { title: "Entwürfe freigegeben", on: "2026-05-15" },
      { title: "Eröffnung", on: "2026-06-30" },
    ],
    assumptions: "Freigaben dauern höchstens drei Werktage, und die Druckerei hat im Juni Platz.",
  },
  start: ({ language, record }) => {
    const [from, until] = [record?.fields.startsOn, record?.fields.dueOn].map((each) =>
      String(each ?? ""),
    );
    return {
      language,
      phases:
        from && until
          ? [{ title: (record?.title ?? "").slice(0, 60), from, until, who: "", result: "" }]
          : [],
    };
  },
  component: ({ config }) => <Plan {...config} />,
});

function Plan({ intro, phases, milestones, assumptions }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const { color, accent } = useColors();
  if (!record) return null;
  const { fields, company } = record;
  const [first] = phases
    .map(({ from }) => from)
    .filter(Boolean)
    .sort();
  const last = phases
    .map(({ until }) => until)
    .filter(Boolean)
    .sort()
    .at(-1);
  const [begin, end] = [String(fields.startsOn ?? first ?? ""), String(fields.dueOn ?? last ?? "")];
  const tasks = [...record.tasks].sort((a, b) => (a.dueOn || "9").localeCompare(b.dueOn || "9"));
  return (
    <Sheet
      kicker={t("Projektplan", "Project plan")}
      title={record.title}
      facts={[
        [t("Beginn", "Start"), begin && day(begin, "long")],
        [t("Ende", "End"), end && day(end, "long")],
        [t("Für", "For"), company?.name],
      ]}
    >
      <P>{intro}</P>
      <Schedule entries={phases} />
      {milestones.length > 0 && (
        <Row style={{ flexWrap: "wrap", rowGap: 8, marginTop: 8 }}>
          {milestones.map(({ title, on }, index) => (
            <Row key={String(index)} together style={{ width: "33.33%", gap: 9, paddingRight: 10 }}>
              <Box
                style={{
                  width: 7,
                  height: 7,
                  marginTop: 4,
                  marginLeft: 2,
                  backgroundColor: color,
                  transform: "rotate(45deg)",
                }}
              />
              <Box style={{ flex: 1 }}>
                <Text style={{ fontWeight: 600 }}>{title}</Text>
                <Text>{on && day(on)}</Text>
              </Box>
            </Row>
          ))}
        </Row>
      )}
      {phases.length > 0 && (
        <Heading>
          {t("Was am Ende jeder Phase da ist", "What is there at the end of each phase")}
        </Heading>
      )}
      {phases.map(({ title, who, result }, index) => (
        <Row
          key={String(index)}
          together
          style={{
            gap: 12,
            paddingVertical: 7,
            borderTopWidth: index ? 0.6 : 0.9,
            borderColor: index ? LINE : INK,
          }}
        >
          <Text style={{ width: 18, fontWeight: 600, color: accent }}>{index + 1}</Text>
          <Text style={{ width: 110, fontWeight: 600 }}>{title}</Text>
          <Text style={{ flex: 1 }}>{result}</Text>
          <Text style={{ width: 90 }}>{who}</Text>
        </Row>
      ))}
      {assumptions && (
        <Note title={t("Worauf der Plan baut", "What the plan relies on")}>{assumptions}</Note>
      )}
      {tasks.length > 0 && <Heading ahead={96}>{t("Aufgaben", "Tasks")}</Heading>}
      {tasks.length > 0 && (
        <Table
          columns={[
            { title: t("Bis", "Until"), width: 66 },
            { title: t("Aufgabe", "Task") },
            { title: t("Wer", "Who"), width: 100 },
            { title: t("Stand", "Status"), width: 56 },
          ]}
          rows={tasks.map(({ dueOn, title, assignee, isDone }) => [
            dueOn && day(dueOn),
            title,
            assignee,
            <Status key="status" tone={isDone ? "good" : "idle"}>
              {isDone ? t("Erledigt", "Done") : t("Offen", "Open")}
            </Status>,
          ])}
        />
      )}
    </Sheet>
  );
}
