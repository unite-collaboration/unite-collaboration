import {
  Card,
  Columns,
  GREY,
  Heading,
  LINE,
  Note,
  P,
  Points,
  Sheet,
  Stats,
  Table,
  type Tone,
} from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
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

const light = (en: string, de: string) =>
  choice(
    { en, de },
    {
      good: { en: "Green", de: "Grün" },
      waiting: { en: "Yellow", de: "Gelb" },
      bad: { en: "Red", de: "Rot" },
    },
  );
const part = (en: string, de: string) =>
  group(
    { en, de },
    {
      light: light("Light", "Ampel"),
      note: text({ en: "In a few words", de: "In wenigen Worten" }, { max: 100 }),
    },
  );
const config = z.strictObject({
  language: language(),
  asOf: day({ en: "As of", de: "Stand" }),
  overall: light("Overall", "Insgesamt"),
  summary: text({ en: "Where we are", de: "Wo wir stehen" }, { max: 700 }),
  time: part("Time", "Zeit"),
  budget: part("Budget", "Budget"),
  scope: part("Scope", "Umfang"),
  achieved: list(
    { en: "Achieved since last time", de: "Seit dem letzten Mal erreicht" },
    text({ en: "Entry", de: "Punkt" }, { max: 140 }),
    { max: 6 },
  ),
  next: list(
    { en: "Next steps", de: "Nächste Schritte" },
    text({ en: "Entry", de: "Punkt" }, { max: 140 }),
    { max: 6 },
  ),
  risks: list(
    { en: "Risks", de: "Risiken" },
    group(
      { en: "Risk", de: "Risiko" },
      {
        title: line({ en: "What could happen", de: "Was passieren könnte" }, { max: 140 }),
        measure: text({ en: "What we do about it", de: "Was wir dagegen tun" }, { max: 160 }),
        light: light("How serious", "Wie ernst"),
      },
    ),
    { max: 6 },
  ),
  needed: text({ en: "What we need from you", de: "Was wir von euch brauchen" }, { max: 500 }),
});

export default defineTemplate({
  name: { en: "Project status", de: "Projektstatus" },
  description: {
    en: "Where a project stands: traffic lights, progress, open tasks, risks and what comes next.",
    de: "Wo ein Projekt steht: Ampeln, Fortschritt, offene Aufgaben, Risiken und was als Nächstes kommt.",
  },
  records: ["project"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    asOf: "2026-05-04",
    overall: "waiting",
    summary:
      "Der Entwurf für die Tafel kommt **eine Woche später**. Der Termin für die Eröffnung hält.",
    time: { light: "waiting", note: "Eine Woche Verzug beim Entwurf" },
    budget: { light: "good", note: "61 % verbraucht, wie geplant" },
    scope: { light: "good", note: "Keine Änderungen" },
    achieved: ["24 Gespräche geführt, vier mehr als geplant", "Öffnungszeiten für 2026 festgelegt"],
    next: [
      "Ergebnisse am 7. Mai vorstellen",

      "Angebot der Druckerei einholen",
    ],
    risks: [
      {
        title: "Die Druckerei hat im Juni wenig Kapazität",
        measure: "Platz bis 15. Mai reservieren.",
        light: "waiting",
      },
    ],
    needed: "Bis Freitag eine Entscheidung, ob die Tafel beidseitig bedruckt wird.",
  },
  start: ({ language, record, today }) => ({
    language,
    asOf: today,
    overall: "good",
    summary: shorten(sectionsOf(record?.text ?? [])[0]?.paragraphs.join(" ") ?? "", 700),
    time: { light: "good", note: "" },
    budget: { light: "good", note: "" },
    scope: { light: "good", note: "" },
    next: (record?.tasks ?? [])
      .filter(({ isDone }) => !isDone)
      .slice(0, 3)
      .map(({ title }) => shorten(title, 140)),
  }),
  component: ({ config }) => <ProjectStatus {...config} />,
});

const lights = { good: "#2e9e5b", waiting: "#e3a008", bad: "#d0392e" } satisfies Partial<
  Record<Tone, string>
>;
type Light = keyof typeof lights;
const Lamp = ({ light, size = 11 }: { light: Light; size?: number }) => (
  <Row style={{ gap: size / 3, paddingTop: size / 5 }}>
    {(["bad", "waiting", "good"] as const).map((each) => (
      <Box
        key={each}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: each === light ? lights[each] : "#e4e4e8",
        }}
      />
    ))}
  </Row>
);

function ProjectStatus(props: z.output<typeof config>) {
  const { asOf, overall, summary, time, budget, scope, achieved, next, risks, needed } = props;
  const { record, t, day, number, percent } = useAsset();
  if (!record) return null;
  const { tasks, fields } = record;
  const done = tasks.filter(({ isDone }) => isDone).length;
  const open = tasks.filter(({ isDone }) => !isDone);
  const late = open.filter(({ dueOn }) => dueOn && asOf && dueOn < asOf);
  const dueOn = String(fields.dueOn ?? "");
  const says = {
    good: t("Alles im Plan", "On track"),
    waiting: t("Aufmerksam bleiben", "Needs attention"),
    bad: t("Es brennt", "Off track"),
  };
  return (
    <Sheet
      kicker={t("Projektstatus", "Project status")}
      title={record.title}
      facts={[
        [t("Stand", "As of"), asOf && day(asOf, "long")],
        [t("Für", "For"), record.company?.name],
        [t("Fertig bis", "Due on"), dueOn && day(dueOn, "long")],
      ]}
    >
      <Row style={{ alignItems: "center", gap: 12, marginBottom: 8 }}>
        <Lamp light={overall} size={17} />
        <Text style={{ fontSize: 14, fontWeight: 600 }}>{says[overall]}</Text>
      </Row>
      <P>{summary}</P>
      <Columns gap={12}>
        {(
          [
            [t("Zeit", "Time"), time],
            ["Budget", budget],
            [t("Umfang", "Scope"), scope],
          ] as const
        ).map(([title, { light, note }]) => (
          <Box
            key={title}
            style={{ flexGrow: 1, borderTopWidth: 0.6, borderColor: LINE, paddingTop: 9 }}
          >
            <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontWeight: 600 }}>{title}</Text>
              <Lamp light={light} size={8} />
            </Row>
            {note && (
              <Text style={{ fontSize: 8.5, color: GREY, marginTop: 2 }}>
                <Inline>{note}</Inline>
              </Text>
            )}
          </Box>
        ))}
      </Columns>
      {needed && (
        <Note title={t("Das brauchen wir von euch", "What we need from you")} tone="waiting">
          {needed}
        </Note>
      )}

      {tasks.length > 0 && (
        <Stats
          items={[
            {
              value: percent(Math.round((done / tasks.length) * 100)),
              label: t(
                `erledigt, ${done} von ${tasks.length} Aufgaben`,
                `done, ${done} of ${tasks.length} tasks`,
              ),
            },
            { value: number(open.length), label: t("offen", "open") },
            { value: number(late.length), label: t("überfällig", "overdue") },
          ]}
        />
      )}
      <Box together>
        <Columns gap={12}>
          {achieved.some(Boolean) && (
            <Card title={t("Seit dem letzten Mal erreicht", "Achieved since last time")}>
              <Points items={achieved} />
            </Card>
          )}
          {next.some(Boolean) && (
            <Card title={t("Nächste Schritte", "Next steps")}>
              <Points kind="number" items={next} />
            </Card>
          )}
        </Columns>
      </Box>
      {open.length > 0 && <Heading>{t("Offene Aufgaben", "Open tasks")}</Heading>}
      {open.length > 0 && (
        <Table
          columns={[
            { title: t("Aufgabe", "Task") },
            { title: t("Wer", "Who"), width: 110 },
            { title: t("Bis", "Until"), width: 70 },
          ]}
          rows={open.map((task) => [
            task.title,
            task.assignee,
            task.dueOn && (
              <Text
                key="due"
                style={{
                  fontSize: 9,
                  ...(late.includes(task) && { color: "#b3261e", fontWeight: 600 }),
                }}
              >
                {day(task.dueOn)}
              </Text>
            ),
          ])}
        />
      )}
      {risks.length > 0 && (
        <Box together>
          <Heading>{t("Risiken", "Risks")}</Heading>
          <Table
            columns={[
              { title: "", width: 10 },
              { title: t("Was passieren könnte", "What could happen") },
              { title: t("Was wir dagegen tun", "What we do about it") },
            ]}
            rows={risks.map(({ title, measure, light }) => [
              <Box
                key="light"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  marginTop: 3,
                  backgroundColor: lights[light],
                }}
              />,
              title,
              measure,
            ])}
          />
        </Box>
      )}
    </Sheet>
  );
}
