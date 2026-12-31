import { Card, Columns, GREY, Heading, Points, Sheet, Table, useColors } from "@unite/design";
import {
  Box,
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

const entries = (en: string, de: string, max: number) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 140 }), { max });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  sentence: text({ en: "In one sentence", de: "In einem Satz" }, { max: 260 }),
  goals: entries("What we want to reach", "Was wir erreichen wollen", 6),
  excluded: entries("What this is not", "Was es nicht ist", 6),
  milestones: list(
    { en: "Milestones", de: "Meilensteine" },
    group(
      { en: "Milestone", de: "Meilenstein" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 45 }),
        on: day({ en: "Day", de: "Tag" }),
      },
    ),
    { max: 6 },
  ),
  people: list(
    { en: "Who is part of it", de: "Wer dabei ist" },
    group(
      { en: "Person", de: "Person" },
      {
        name: line({ en: "Name", de: "Name" }, { max: 60 }),
        role: line({ en: "Task in the project", de: "Aufgabe im Projekt" }, { max: 100 }),
        contact: line({ en: "How to reach them", de: "Erreichbar über" }, { max: 60 }),
      },
    ),
    { max: 16 },
  ),
  together: list(
    { en: "How we work together", de: "Wie wir zusammenarbeiten" },
    group(
      { en: "Rule", de: "Vereinbarung" },
      {
        title: line({ en: "What about", de: "Worum es geht" }, { max: 40 }),
        text: text({ en: "Agreement", de: "Vereinbarung" }, { max: 200 }),
      },
    ),
    { max: 8 },
  ),
  questions: entries("Open questions", "Offene Fragen", 10),
});

export default defineTemplate({
  name: { en: "Kickoff brief", de: "Projektauftakt" },
  description: {
    en: "Everything that all have to know on the first day of a project, on one or two pages.",
    de: "Alles, was am ersten Tag eines Projekts alle wissen müssen, auf ein bis zwei Seiten.",
  },
  records: ["project", "meeting"],
  config,
  example: {
    language: "de",
    title: "Neuer Auftritt am Hafen",
    sentence:
      "Bis zum Sommer erkennt jede und jeder schon an der Tür, dass man hier **beraten** wird, und findet im Netz dieselben Angaben wie vor Ort.",
    goals: [
      "Öffnungszeiten sind überall gleich",
      "Beratung ist im Laden sichtbar",
      "Doppelt so viele Termine über die Website",
    ],
    excluded: ["Kein neues Logo", "Kein Onlineshop", "Kein Umbau im Lager"],
    milestones: [
      { title: "Auftakt", on: "2026-03-02" },
      { title: "Gespräche fertig", on: "2026-04-10" },
      { title: "Entwürfe", on: "2026-05-08" },
      { title: "Freigabe", on: "2026-05-29" },
      { title: "Eröffnung", on: "2026-06-30" },
    ],
    people: [
      {
        name: "Mira Sommer",
        role: "Auftraggeberin, gibt frei",
        contact: "mira.sommer@hafen.example",
      },
      {
        name: "Jonas Falk",
        role: "Ansprechpartner im Alltag",
        contact: "jonas.falk@hafen.example",
      },
      {
        name: "Aylin Berger",
        role: "Projektleitung",
        contact: "aylin@nordlicht.example",
      },
    ],
    together: [
      { title: "Termine", text: "Jeden Dienstag um 10:00, per Video." },
      { title: "Fragen", text: "Direkt an Aylin, Antwort am selben Tag." },
      { title: "Freigaben", text: "Mira gibt frei, innerhalb von drei Werktagen." },
      { title: "Unterlagen", text: "Alles liegt im Projekt in unite, nichts in E-Mails." },
    ],
    questions: ["Bleibt die Beschriftung am Fenster?", "Wer fotografiert das Team?"],
  },
  start: ({ language, record }) => ({
    language,
    title: (record?.title ?? "").slice(0, 90),
    sentence: shorten(sectionsOf(record?.text ?? [])[0]?.paragraphs[0] ?? "", 260),
    milestones: (record?.tasks ?? [])
      .filter(({ dueOn }) => dueOn)
      .slice(0, 6)
      .map(({ title, dueOn }) => ({ title: shorten(title, 45), on: dueOn })),
    people: (record?.people ?? []).slice(0, 16).map(({ name, role, email }) => ({
      name: name.slice(0, 60),
      role: role.slice(0, 100),
      contact: email.length > 60 ? "" : email,
    })),
  }),
  component: ({ config }) => <Kickoff {...config} />,
});

/** Dots on a line, from the first day to the last. All as far apart, so that their words have room. */
function Milestones({ items }: { items: { title: string; on: string }[] }) {
  const { color } = useColors();
  const { day } = useAsset();
  return (
    <Row together style={{ marginTop: 6, marginBottom: 6 }}>
      {items.map(({ title, on }, index) => (
        <Box key={String(index)} style={{ flex: 1, paddingRight: 8 }}>
          <Box style={{ height: 9, marginBottom: 6 }}>
            {index < items.length - 1 && (
              <Box
                style={{
                  position: "absolute",
                  left: 0,
                  right: -8,
                  top: 3.7,
                  height: 1.6,
                  backgroundColor: color,
                }}
              />
            )}
            <Box style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: color }} />
          </Box>
          <Text style={{ fontSize: 8.8, fontWeight: 600 }}>{title}</Text>
          {on && <Text style={{ fontSize: 8, color: GREY }}>{day(on)}</Text>}
        </Box>
      ))}
    </Row>
  );
}

function Kickoff({
  title,
  sentence,
  goals,
  excluded,
  milestones,
  people,
  together,
  questions,
}: z.output<typeof config>) {
  const { t, record } = useAsset();
  const { accent, color } = useColors();
  const dates = milestones.filter(({ title }) => title);
  return (
    <Sheet
      kicker={[t("Projektauftakt", "Kickoff"), record?.company?.name].filter(Boolean).join(" · ")}
      title={title}
    >
      {sentence && (
        <Box style={{ borderLeftWidth: 3, borderColor: color, paddingLeft: 14, marginBottom: 18 }}>
          <Text style={{ fontSize: 14, lineHeight: 1.4 }}>
            <Inline>{sentence}</Inline>
          </Text>
        </Box>
      )}
      <Box together>
        <Columns gap={12}>
          {goals.some(Boolean) && (
            <Card title={t("Das wollen wir erreichen", "What we want to reach")} tone="good">
              <Points kind="check" items={goals} />
            </Card>
          )}
          {excluded.some(Boolean) && (
            <Card title={t("Das ist es nicht", "What this is not")} tone="idle">
              <Points items={excluded} />
            </Card>
          )}
        </Columns>
      </Box>
      {dates.length > 0 && <Heading>{t("Die nächsten Etappen", "Milestones")}</Heading>}
      <Milestones items={dates} />
      {people.length > 0 && <Heading>{t("Wer dabei ist", "Who is part of it")}</Heading>}
      {people.length > 0 && (
        <Table
          columns={[
            { title: "Name", width: 110 },
            { title: t("Aufgabe im Projekt", "Task in the project") },
            { title: t("Erreichbar über", "How to reach them"), width: 150 },
          ]}
          rows={people.map(({ name, role, contact }) => [
            <Text key="name" style={{ fontSize: 9, fontWeight: 600 }}>
              {name}
            </Text>,
            role,
            contact,
          ])}
        />
      )}
      {together.length > 0 && (
        <Heading>{t("So arbeiten wir zusammen", "How we work together")}</Heading>
      )}
      <Row style={{ flexWrap: "wrap", rowGap: 9 }}>
        {together.map(({ title, text }, index) => (
          <Box key={String(index)} together style={{ width: "50%", paddingRight: 18 }}>
            <Text style={{ fontWeight: 600, color: accent }}>{title}</Text>
            <Text>
              <Inline>{text}</Inline>
            </Text>
          </Box>
        ))}
      </Row>
      {questions.some(Boolean) && <Heading>{t("Noch offen", "Still open")}</Heading>}
      <Points kind="check" items={questions} />
    </Sheet>
  );
}
