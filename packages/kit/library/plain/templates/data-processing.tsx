import { Card, Columns, GREY, Points, Sheet, Table } from "@unite/design";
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
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const activity = group(
  { en: "Processing", de: "Verarbeitung" },
  {
    title: line({ en: "What is done", de: "Was geschieht" }, { max: 60 }),
    purpose: line({ en: "What for", de: "Wofür" }, { max: 120 }),
    data: line({ en: "Which data", de: "Welche Daten" }, { max: 140 }),
    people: line({ en: "Whose data", de: "Von wem" }, { max: 80 }),
    basis: line({ en: "Legal basis", de: "Rechtsgrundlage" }, { max: 80 }),
    recipients: line({ en: "Who gets it", de: "Wer sie bekommt" }, { max: 100 }),
    deletion: line({ en: "Deleted", de: "Löschung" }, { max: 80 }),
  },
);
const config = z.strictObject({
  language: language(),
  role: choice(
    { en: "Our role", de: "Unsere Rolle" },
    {
      controller: { en: "Controller", de: "Verantwortlicher" },
      processor: { en: "Processor for the customer", de: "Auftragsverarbeiter für den Kunden" },
    },
  ),
  updatedOn: day({ en: "Last checked on", de: "Zuletzt geprüft am" }),
  contact: line({ en: "Contact for data protection", de: "Kontakt für Datenschutz" }, { max: 90 }),
  activities: list({ en: "Processing", de: "Verarbeitungen" }, activity, { max: 20 }),
  measures: list(
    { en: "How the data is protected", de: "Wie die Daten geschützt sind" },
    line({ en: "Measure", de: "Maßnahme" }, { max: 120 }),
    { max: 8 },
  ),
  note: text({ en: "Transfers and other notes", de: "Übermittlungen und Hinweise" }, { max: 600 }),
});

export default defineTemplate({
  name: { en: "Overview of data processing", de: "Übersicht der Datenverarbeitung" },
  description: {
    en: "Which personal data is processed for what, on which basis, who gets it and when it is deleted.",
    de: "Welche personenbezogenen Daten wofür verarbeitet werden, auf welcher Grundlage, wer sie bekommt und wann sie gelöscht werden.",
  },
  records: ["company", "project"],
  config,
  example: {
    language: "de",
    role: "processor",
    updatedOn: "2026-02-20",
    contact: "datenschutz@nordlicht.example",
    activities: [
      {
        title: "Interviews aufnehmen",
        purpose: "Gespräche richtig wiedergeben",
        data: "Stimme, Bild, Aussagen",
        people: "Befragte",
        basis: "Einwilligung",
        recipients: "Projektteam",
        deletion: "drei Monate nach dem Bericht",
      },
      {
        title: "Termine vereinbaren",
        purpose: "Befragte einladen und erinnern",
        data: "Name, E-Mail, Telefonnummer",
        people: "Befragte",
        basis: "Einwilligung",
        recipients: "Projektteam, Kalenderdienst",
        deletion: "zwei Wochen nach dem Gespräch",
      },
      {
        title: "Gutscheine versenden",
        purpose: "Dankeschön für die Teilnahme",
        data: "Name, Anschrift, Betrag",
        people: "Befragte",
        basis: "Vertrag, Aufbewahrungspflicht",
        recipients: "Buchhaltung, Steuerberatung",
        deletion: "nach sieben Jahren",
      },
    ],
    measures: [
      "Zugang nur für namentlich genannte Personen",
      "Verschlüsselte Übertragung und Speicherung",
      "Aufnahmen bleiben auf Geräten der Firma",
      "Namen werden vor der Auswertung entfernt",
    ],
    note: "Alle Daten bleiben in der Europäischen Union.",
  },
  start: ({ language, today }) => ({ language, role: "controller", updatedOn: today }),
  component: ({ config }) => <Processing {...config} />,
});

function Processing(props: z.output<typeof config>) {
  const { role, updatedOn, contact, activities, measures, note } = props;
  const { record, own, t, day } = useAsset();
  const two = (first: string, second: string) => (
    <Box key={first}>
      <Text style={{ fontSize: 8.5 }}>
        <Inline>{first}</Inline>
      </Text>
      {second && <Text style={{ fontSize: 8, color: GREY }}>{second}</Text>}
    </Box>
  );
  return (
    <Sheet
      orientation="landscape"
      title={t("Verarbeitung personenbezogener Daten", "Processing of personal data")}
      lead={record?.type === "project" ? record.title : ""}
      facts={[
        [
          role === "controller"
            ? t("Verantwortlich", "Controller")
            : t("Auftragsverarbeiter", "Processor"),
          own.name,
        ],
        [t("Verantwortlich", "Controller"), role === "processor" && record?.company?.name],
        [t("Kontakt", "Contact"), contact || own.email],
        [t("Zuletzt geprüft am", "Last checked on"), updatedOn && day(updatedOn)],
      ]}
    >
      {activities.length > 0 && (
        <Table
          size={8.5}
          columns={[
            { title: t("Was geschieht und wofür", "What is done, and what for"), share: 1.3 },
            { title: t("Welche Daten, von wem", "Which data, and whose"), share: 1.3 },
            { title: t("Rechtsgrundlage", "Legal basis") },
            { title: t("Wer sie bekommt", "Who gets it") },
            { title: t("Löschung", "Deleted") },
          ]}
          rows={activities.map(({ title, purpose, data, people, basis, recipients, deletion }) => [
            two(`**${title}**`, purpose),
            two(data, people),
            basis,
            recipients,
            deletion,
          ])}
        />
      )}
      <Box together style={{ marginTop: 14 }}>
        <Columns gap={14}>
          {measures.some(Boolean) && (
            <Card title={t("So sind die Daten geschützt", "How the data is protected")}>
              <Points items={measures} />
            </Card>
          )}
          {note.trim() && <Card title={t("Hinweise", "Notes")}>{note}</Card>}
        </Columns>
      </Box>
    </Sheet>
  );
}
