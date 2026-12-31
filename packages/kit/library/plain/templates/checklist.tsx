import { Blank, Columns, GREY, Heading, LINE, Sheet, useColors } from "@unite/design";
import {
  Box,
  defineTemplate,
  flag,
  group,
  Inline,
  language,
  line,
  list,
  Path,
  Row,
  Svg,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const entry = group(
  { en: "Entry", de: "Punkt" },
  {
    text: text({ en: "What", de: "Was" }, { max: 200 }),
    note: line({ en: "Note", de: "Hinweis" }, { max: 160 }),
    done: flag({ en: "Done", de: "Erledigt" }),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  lead: text({ en: "What it is for", de: "Wofür sie ist" }, { max: 300 }),
  parts: list(
    { en: "Parts", de: "Abschnitte" },
    group(
      { en: "Part", de: "Abschnitt" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 80 }),
        entries: list({ en: "Entries", de: "Punkte" }, entry, { max: 40 }),
      },
    ),
    { max: 12 },
  ),
  initials: flag(
    { en: "Room for initials", de: "Platz für Kürzel" },
    {
      hint: {
        en: "To fill in by hand, with who and when below",
        de: "Zum Ausfüllen von Hand, unten mit Name und Datum",
      },
    },
  ),
});

export default defineTemplate({
  name: { en: "Checklist", de: "Checkliste" },
  description: {
    en: "A list to tick off, in parts, on paper or as it stands. Starts from the tasks of a project or the lists of a document.",
    de: "Eine Liste zum Abhaken, in Abschnitten. Beginnt mit den Aufgaben eines Projekts oder den Listen eines Dokuments.",
  },
  records: ["project", "document"],
  config,
  example: {
    language: "de",
    title: "Der Tag vor der Eröffnung",
    lead: "Einmal von oben nach unten durchgehen. Was nicht erledigt ist, bekommt einen Namen, bevor jemand nach Hause geht.",
    parts: [
      {
        title: "Eingang",
        entries: [
          {
            text: "Tafel hängt gerade und ist sauber",
            note: "Mikrofasertuch liegt unter der Kassa",
            done: true,
          },
          { text: "Aufsteller mit den Sonderzeiten steht bereit", note: "", done: true },
          {
            text: "Licht über der Tür geht um 7:30 an",
            note: "Zeitschaltuhr im Sicherungskasten",
            done: false,
          },
        ],
      },
      {
        title: "Laden",
        entries: [
          { text: "Tisch für Beratung mit zwei Stühlen", note: "", done: false },
          {
            text: "Wechselgeld gezählt",
            note: "200 € in kleinen Scheinen und Münzen",
            done: false,
          },
          { text: "Namensschilder für alle, die arbeiten", note: "", done: false },
        ],
      },
      {
        title: "Im Netz",
        entries: [
          {
            text: "Öffnungszeiten auf der Website stimmen",
            note: "Auch in den Kartendiensten nachsehen",
            done: false,
          },
          {
            text: "Termin buchen und wieder absagen",
            note: "Einmal am Telefon, einmal am Computer",
            done: false,
          },
        ],
      },
    ],
    initials: true,
  },
  start: ({ language, record }) => {
    const sections = sectionsOf(record?.text ?? []).filter(({ points }) => points.length);
    const tasks = (record?.tasks ?? []).map(({ title, assignee, isDone }) => ({
      text: shorten(title, 200),
      note: assignee.slice(0, 160),
      done: isDone,
    }));
    const lists = sections.map(({ title, points }) => ({
      title: shorten(title, 80),
      entries: points
        .slice(0, 40)
        .map((point) => ({ text: shorten(point, 200), note: "", done: false })),
    }));
    return {
      language,
      title: (record?.title ?? "").slice(0, 90),
      parts:
        record?.type === "project" && tasks.length
          ? [{ title: "", entries: tasks.slice(0, 40) }]
          : lists.slice(0, 12),
      initials: true,
    };
  },
  component: ({ config }) => <Checklist {...config} />,
});

function Checklist({ title, lead, parts, initials }: z.output<typeof config>) {
  const { t } = useAsset();
  const { accent } = useColors();
  const all = parts.flatMap(({ entries }) => entries).filter(({ text }) => text.trim());
  const done = all.filter((each) => each.done).length;
  const count = done
    ? t(`${done} von ${all.length} erledigt`, `${done} of ${all.length} done`)
    : t(`${all.length} Punkte`, `${all.length} entries`);
  return (
    <Sheet
      kicker={[t("Checkliste", "Checklist"), all.length > 0 && count].filter(Boolean).join(" · ")}
      title={title}
      lead={lead}
    >
      {parts.map(({ title, entries }, index) => (
        <Box key={String(index)}>
          {title && <Heading>{title}</Heading>}
          {entries
            .filter(({ text }) => text.trim())
            .map(({ text, note, done }, at) => (
              <Row
                key={String(at)}
                together
                style={{
                  gap: 12,
                  alignItems: "center",
                  paddingVertical: 8,
                  borderTopWidth: at ? 0.6 : 0,
                  borderColor: LINE,
                }}
              >
                <Box
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    borderWidth: 1.1,
                    borderColor: done ? accent : "#9a9aa4",
                    alignItems: "center",
                    justifyContent: "center",
                    ...(done && { backgroundColor: accent }),
                  }}
                >
                  {done && (
                    <Svg viewBox="0 0 20 20" width={12} height={12}>
                      <Path d="M4 10.5l4 4 8-9" stroke="#ffffff" strokeWidth={2.4} fill="none" />
                    </Svg>
                  )}
                </Box>
                <Box style={{ flex: 1 }}>
                  <Text style={{ fontWeight: 500 }}>
                    <Inline>{text}</Inline>
                  </Text>
                  {note && (
                    <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY }}>{note}</Text>
                  )}
                </Box>
                {initials && (
                  <Box
                    style={{
                      width: 54,
                      height: 16,
                      borderBottomWidth: 0.6,
                      borderColor: "#9a9aa4",
                    }}
                  />
                )}
              </Row>
            ))}
        </Box>
      ))}
      {initials && (
        <Box together style={{ marginTop: 26 }}>
          <Columns gap={24}>
            <Blank label={t("Geprüft von", "Checked by")} />
            <Blank label={t("Datum", "Date")} />
            <Blank label={t("Unterschrift", "Signature")} />
          </Columns>
        </Box>
      )}
    </Sheet>
  );
}
