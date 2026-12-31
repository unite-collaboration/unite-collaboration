import { Heading, Note, P, Points, Sheet, Signatures, Table } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  text,
  useAsset,
  z,
} from "@unite/kit";

const defect = group(
  { en: "Defect", de: "Mangel" },
  {
    title: line({ en: "What", de: "Was" }, { max: 160 }),
    who: line({ en: "Who fixes it", de: "Wer behebt ihn" }, { max: 40 }),
    until: day({ en: "Until", de: "Bis" }),
  },
);
const config = z.strictObject({
  language: language(),
  day: day({ en: "Date", de: "Datum" }),
  place: line({ en: "Place", de: "Ort" }, { max: 60 }),
  customer: line({ en: "For the customer", de: "Für den Auftraggeber" }, { max: 60 }),
  contractor: line({ en: "For us", de: "Für uns" }, { max: 60 }),
  result: choice(
    { en: "Result", de: "Ergebnis" },
    {
      accepted: { en: "Accepted", de: "Abgenommen" },
      defects: { en: "Accepted with defects", de: "Abgenommen mit Mängeln" },
      refused: { en: "Not accepted", de: "Nicht abgenommen" },
    },
  ),
  checked: list(
    { en: "What was checked", de: "Was geprüft wurde" },
    line({ en: "Service", de: "Leistung" }, { max: 160 }),
    { max: 25 },
  ),
  defects: list({ en: "Defects", de: "Mängel" }, defect, { max: 20 }),
  notes: text({ en: "Notes", de: "Anmerkungen" }, { max: 800 }),
});

export default defineTemplate({
  name: { en: "Acceptance protocol", de: "Abnahmeprotokoll" },
  description: {
    en: "The customer confirms that the work is done, or writes down what still has to be fixed.",
    de: "Der Kunde bestätigt, dass die Arbeit fertig ist, oder hält fest, was noch zu beheben ist.",
  },
  records: ["project", "proposal"],
  config,
  example: {
    language: "de",
    day: "2026-06-26",
    place: "Uferstraße 48, Linz",
    customer: "Mira Sommer",
    contractor: "Aylin Berger",
    result: "defects",
    checked: [
      "24 Interviews mit Zusammenfassung",
      "Workshop mit dem Team",
      "Tafel am Eingang, montiert",
      "Handbuch, zehn Stück gedruckt",
    ],
    defects: [
      {
        title: "Tafel: Öffnungszeit am Samstag ist falsch",
        who: "Jonas Falk",
        until: "2026-07-03",
      },
      { title: "Handbuch: Seite 7 ist blass gedruckt", who: "Jonas Falk", until: "2026-07-10" },
    ],
    notes: "",
  },
  start: ({ record, language, today }) => ({
    language,
    day: today,
    customer: record?.contact?.name.slice(0, 60) ?? "",
    result: "accepted",
    checked: (
      record?.proposal?.groups.flatMap(({ items }) => items) ??
      record?.tasks.filter(({ isDone }) => isDone) ??
      []
    )
      .slice(0, 25)
      .map(({ title }) => title.slice(0, 160)),
  }),
  component: ({ config }) => <Acceptance {...config} />,
});

function Acceptance({ result, checked, defects, notes, ...props }: z.output<typeof config>) {
  const { record, own, t, day } = useAsset();
  const company = record?.company?.name ?? "";
  const words = {
    accepted: {
      tone: "good",
      title: t("Abgenommen", "Accepted"),
      text: t(
        "Die Leistungen sind vollständig erbracht und werden ohne Mängel abgenommen.",
        "The work is complete and is accepted without defects.",
      ),
    },
    defects: {
      tone: "waiting",
      title: t("Abgenommen mit Mängeln", "Accepted with defects"),
      text: t(
        "Die Leistungen werden abgenommen. Die unten genannten Mängel werden bis zum vereinbarten Tag behoben.",
        "The work is accepted. The defects listed below will be fixed by the agreed day.",
      ),
    },
    refused: {
      tone: "bad",
      title: t("Nicht abgenommen", "Not accepted"),
      text: t(
        "Die Leistungen werden noch nicht abgenommen. Sind die Mängel behoben, gibt es einen neuen Termin.",
        "The work is not accepted yet. Once the defects are fixed, there will be another date.",
      ),
    },
  } as const;
  const { tone, title, text } = words[result];
  return (
    <Sheet
      kicker={t("Abnahmeprotokoll", "Acceptance protocol")}
      title={record?.title ?? t("Abnahme", "Acceptance")}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day, "long")],
        [t("Ort", "Place"), props.place],
        [t("Auftraggeber", "Customer"), company],
        [t("Auftragnehmer", "Contractor"), own.name],
      ]}
    >
      <Note tone={tone} title={title}>
        {text}
      </Note>
      {checked.some(Boolean) && (
        <Heading level={2}>{t("Gemeinsam geprüft", "Checked together")}</Heading>
      )}
      <Points kind="check" items={checked.map((text) => ({ text, done: true }))} />
      {defects.length > 0 && <Heading level={2}>{t("Mängel", "Defects")}</Heading>}
      {defects.length > 0 && (
        <Table
          columns={[
            { title: t("Was", "What") },
            { title: t("Wer behebt ihn", "Who fixes it"), width: 110 },
            { title: t("Bis", "Until"), width: 60, align: "right" },
          ]}
          rows={defects.map(({ title, who, until }) => [title, who, until && day(until)])}
        />
      )}
      <P>{notes}</P>
      <Box style={{ marginTop: 12 }}>
        <Signatures
          people={[
            {
              name: props.customer || company || t("Auftraggeber", "Customer"),
              role: t("für den Auftraggeber", "for the customer"),
            },
            {
              name: props.contractor || own.name,
              role: t("für den Auftragnehmer", "for the contractor"),
            },
          ]}
        />
      </Box>
    </Sheet>
  );
}
