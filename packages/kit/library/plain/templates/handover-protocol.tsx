import { Blank, Heading, P, Points, Sheet, Signatures, Status, Table } from "@unite/design";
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

const entry = group(
  { en: "Entry", de: "Eintrag" },
  {
    title: line({ en: "What", de: "Was" }, { max: 90 }),
    place: line({ en: "Where it is", de: "Wo es ist" }, { max: 90 }),
    state: choice(
      { en: "Status", de: "Stand" },
      {
        done: { en: "Handed over", de: "Übergeben" },
        later: { en: "Follows", de: "Folgt" },
        missing: { en: "Missing", de: "Fehlt" },
      },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  day: day({ en: "Handed over on", de: "Übergeben am" }),
  place: line({ en: "Place", de: "Ort" }, { max: 60 }),
  from: line({ en: "Handed over by", de: "Übergeben von" }, { max: 60 }),
  to: line({ en: "Taken over by", de: "Übernommen von" }, { max: 60 }),
  entries: list({ en: "What is handed over", de: "Was übergeben wird" }, entry, { max: 40 }),
  open: list(
    { en: "Still to do", de: "Noch zu tun" },
    line({ en: "Entry", de: "Punkt" }, { max: 160 }),
    { max: 15 },
  ),
  notes: text({ en: "Good to know", de: "Gut zu wissen" }, { max: 1_000 }),
});

export default defineTemplate({
  name: { en: "Handover protocol", de: "Übergabeprotokoll" },
  description: {
    en: "Records what goes from one person to another, where it is, and what is still open.",
    de: "Hält fest, was von einer Person an eine andere geht, wo es ist und was noch offen ist.",
  },
  records: ["project"],
  config,
  example: {
    language: "de",
    day: "2026-06-30",
    place: "Uferstraße 48, Linz",
    from: "Aylin Berger",
    to: "Mira Sommer",
    entries: [
      { title: "Leitfaden und Fragebogen", place: "Ordner „Hafen“, Unterordner 1", state: "done" },
      {
        title: "Zusammenfassung der Interviews",
        place: "Ordner „Hafen“, Unterordner 2",
        state: "done",
      },
      {
        title: "Druckdaten der Tafel am Eingang",
        place: "Ordner „Hafen“, Unterordner 3",
        state: "done",
      },
      {
        title: "Schlüssel zum Ausstellungsraum",
        place: "2 Stück, persönlich übergeben",
        state: "done",
      },
      { title: "Fotos vom Workshop", place: "kommen per Link", state: "later" },
    ],
    open: ["Freigaben für drei Fotos einholen", "Öffnungszeiten auf der Website anpassen"],
    notes:
      "Die Tafel wird von der Druckerei bei Bedarf in fünf Werktagen nachgedruckt. Zugangsdaten werden **getrennt** weitergegeben und stehen nicht in diesem Protokoll.",
  },
  start: ({ record, language, today }) => ({
    language,
    day: today,
    to: record?.contact?.name ?? "",
    entries: (record?.tasks ?? [])
      .filter(({ isDone }) => isDone)
      .slice(0, 40)
      .map(({ title }) => ({ title: title.slice(0, 90), place: "", state: "done" as const })),
    open: (record?.tasks ?? [])
      .filter(({ isDone }) => !isDone)
      .slice(0, 15)
      .map(({ title }) => title.slice(0, 160)),
  }),
  component: ({ config }) => <Handover {...config} />,
});

function Handover({ place, from, to, entries, open, notes, ...props }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const states = {
    done: <Status tone="good">{t("Übergeben", "Handed over")}</Status>,
    later: <Status tone="waiting">{t("Folgt", "Follows")}</Status>,
    missing: <Status tone="bad">{t("Fehlt", "Missing")}</Status>,
  };
  return (
    <Sheet
      kicker={t("Übergabeprotokoll", "Handover protocol")}
      title={record?.title ?? t("Übergabe", "Handover")}
      facts={[
        [t("Übergeben am", "Handed over on"), props.day && day(props.day, "long")],
        [t("Ort", "Place"), place],
        [t("Übergeben von", "Handed over by"), from],
        [t("Übernommen von", "Taken over by"), to],
      ]}
    >
      {entries.length > 0 && (
        <Table
          columns={[
            { title: "", width: 16 },
            { title: t("Was", "What") },
            { title: t("Wo es ist", "Where it is") },
            { title: t("Stand", "Status"), width: 66 },
          ]}
          rows={entries.map(({ title, place, state }, index) => [
            String(index + 1),
            `**${title}**`,
            place,
            states[state],
          ])}
        />
      )}
      <Box together>
        {" "}
        {open.some(Boolean) && <Heading level={2}>{t("Noch zu tun", "Still to do")}</Heading>}
        <Points kind="check" items={open} />
      </Box>
      {notes.trim() && <Heading level={2}>{t("Gut zu wissen", "Good to know")}</Heading>}
      <P>{notes}</P>
      <Box together style={{ marginTop: 10 }}>
        <Blank label={t("Beim Übergeben ergänzt", "Added at the handover")} lines={2} />
        <Signatures
          people={[
            {
              name: from || t("Übergeben von", "Handed over by"),
              role: from && t("übergibt", "hands over"),
            },
            {
              name: to || t("Übernommen von", "Taken over by"),
              role: to && t("übernimmt", "takes over"),
            },
          ]}
        />
      </Box>
    </Sheet>
  );
}
