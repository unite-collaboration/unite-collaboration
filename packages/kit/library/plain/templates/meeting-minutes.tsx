import { GREY, Heading, Note, RecordText, Sheet, Small, Status, Table } from "@unite/design";
import {
  Box,
  defineTemplate,
  flag,
  Inline,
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
  time: line(
    { en: "Time", de: "Uhrzeit" },
    { max: 40, hint: { en: "Such as 10:00 to 11:30", de: "Etwa 10:00 bis 11:30" } },
  ),
  absent: line({ en: "Not there", de: "Nicht dabei" }, { max: 160 }),
  summary: text({ en: "In short", de: "Kurz gesagt" }, { max: 600 }),
  decisions: list(
    { en: "Decisions", de: "Beschlüsse" },
    text({ en: "Decision", de: "Beschluss" }, { max: 300 }),
    { max: 20 },
  ),
  notes: flag({ en: "Also show the notes", de: "Auch die Notizen zeigen" }),
  next: line({ en: "Next meeting", de: "Nächstes Treffen" }, { max: 120 }),
});

export default defineTemplate({
  name: { en: "Meeting minutes", de: "Protokoll" },
  description: {
    en: "Who was there, what was decided, and who does what until when. The text and the tasks come from the meeting.",
    de: "Wer dabei war, was beschlossen wurde und wer was bis wann macht. Text und Aufgaben kommen aus dem Meeting.",
  },
  records: ["meeting"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    time: "10:00 bis 11:30",
    absent: "Lena Winter (Buchhaltung)",
    summary:
      "Wir starten mit den Gesprächen vor Ort. Die Website kommt erst dran, wenn die Öffnungszeiten überall **gleich angeschrieben** sind.",
    decisions: [
      "Die Öffnungszeiten werden bis Mitte April vereinheitlicht: Tür, Website und Kartendienste.",
      "Am Samstag ist immer jemand für Beratung eingeteilt.",
    ],
    notes: false,
    next: "Donnerstag, 9. April 2026, 10:00, wieder in Linz",
  },
  start: ({ language }) => ({ language }),
  component: ({ config }) => <Minutes {...config} />,
});

function Minutes({ time, absent, summary, decisions, notes, next }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  if (!record) return null;
  const { fields, people, tasks } = record;
  const on = String(fields.startsAt ?? fields.on ?? "").slice(0, 10);
  const decided = decisions.filter((each) => each.trim());
  return (
    <Sheet
      kicker={t("Protokoll", "Minutes")}
      title={record.title}
      facts={[
        [t("Datum", "Date"), on && day(on, "long")],
        [t("Uhrzeit", "Time"), time],
        [t("Ort", "Place"), String(fields.location ?? "")],
        [t("Mit", "With"), record.company?.name],
      ]}
    >
      {people.length > 0 && (
        <Row style={{ flexWrap: "wrap", rowGap: 7, marginBottom: 4 }}>
          {people.map(({ id, name, role }) => (
            <Box key={id} style={{ width: "33.33%", paddingRight: 10 }}>
              <Text style={{ fontWeight: 500 }}>{name}</Text>
              {role && <Small>{role}</Small>}
            </Box>
          ))}
        </Row>
      )}
      {absent && (
        <Small style={{ marginTop: 3 }}>{`${t("Nicht dabei", "Not there")}: ${absent}`}</Small>
      )}
      {summary && (
        <Box style={{ marginTop: 8 }}>
          <Note title={t("Kurz gesagt", "In short")}>{summary}</Note>
        </Box>
      )}
      {decided.length > 0 && <Heading>{t("Beschlüsse", "Decisions")}</Heading>}
      {decided.map((words, index) => (
        <Row key={String(index)} together style={{ gap: 10, marginBottom: 6 }}>
          <Box style={{ width: 32 }}>
            <Status tone="good">{`B${index + 1}`}</Status>
          </Box>
          <Text style={{ flex: 1 }}>
            <Inline>{words}</Inline>
          </Text>
        </Row>
      ))}
      {tasks.length > 0 && <Heading>{t("Wer macht was", "Who does what")}</Heading>}
      {tasks.length > 0 && (
        <Table
          columns={[
            { title: t("Aufgabe", "Task") },
            { title: t("Wer", "Who"), width: 100 },
            { title: t("Bis", "Until"), width: 62 },
            { title: t("Stand", "Status"), width: 52 },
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
      {next && (
        <Note title={t("Nächstes Treffen", "Next meeting")} tone="idle">
          {next}
        </Note>
      )}
      {record.text.length > 0 && <Heading>{t("Im Einzelnen", "In detail")}</Heading>}
      <RecordText blocks={record.text} />
      {notes && record.notes.length > 0 && (
        <Box style={{ color: GREY }}>
          <Heading>{t("Notizen", "Notes")}</Heading>
          <RecordText blocks={record.notes} />
        </Box>
      )}
    </Sheet>
  );
}
