import { GREY, Heading, LINE, Note, Points, Sheet, Small, Status } from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  Inline,
  language,
  line,
  list,
  number,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const item = group(
  { en: "Point", de: "Punkt" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 120 }),
    note: text({ en: "What it is about", de: "Worum es geht" }, { max: 300 }),
    who: line({ en: "Who", de: "Wer" }, { max: 60 }),
    minutes: number({ en: "Minutes", de: "Minuten" }, { min: 0, max: 480 }),
    kind: choice(
      { en: "What for", de: "Wozu" },
      {
        inform: { en: "Inform", de: "Informieren" },
        discuss: { en: "Discuss", de: "Besprechen" },
        decide: { en: "Decide", de: "Entscheiden" },
      },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  begins: line(
    { en: "Begins at", de: "Beginn" },
    { max: 5, hint: { en: "Such as 09:00", de: "Etwa 09:00" } },
  ),
  goal: text(
    { en: "What we want to have at the end", de: "Was wir am Ende haben wollen" },
    { max: 400 },
  ),
  items: list({ en: "Points", de: "Punkte" }, item, { max: 30 }),
  prepare: list(
    { en: "To prepare", de: "Bitte vorbereiten" },
    text({ en: "Entry", de: "Punkt" }, { max: 200 }),
    { max: 12 },
  ),
});
type Kind = z.output<typeof item>["kind"];

export default defineTemplate({
  name: { en: "Agenda", de: "Tagesordnung" },
  description: {
    en: "What a meeting is for, point by point, with times that add up by themselves.",
    de: "Wozu ein Meeting da ist, Punkt für Punkt, mit Zeiten, die sich von selbst ergeben.",
  },
  records: ["meeting"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    begins: "10:00",
    goal: "Alle wissen, wie die Befragung abläuft, und wir haben uns auf **drei Fragen** geeinigt, die sie beantworten soll.",
    items: [
      { title: "Ankommen und Vorstellen", note: "", who: "Alle", minutes: 10, kind: "inform" },
      {
        title: "Was ihr schon wisst",
        note: "Zahlen aus dem Laden und Rückmeldungen aus dem letzten Jahr.",
        who: "Mira Sommer",
        minutes: 20,
        kind: "inform",
      },
      {
        title: "Welche Fragen offen sind",
        note: "Wir sammeln und ordnen. Was davon lässt sich nur im Gespräch klären?",
        who: "Aylin Berger",
        minutes: 30,
        kind: "discuss",
      },
      {
        title: "Die drei wichtigsten Fragen",
        note: "Danach richtet sich der Leitfaden.",
        who: "Mira Sommer",
        minutes: 15,
        kind: "decide",
      },
      {
        title: "Termine und Zuständigkeiten",
        note: "",
        who: "Jonas Falk",
        minutes: 15,
        kind: "decide",
      },
    ],
    prepare: [
      "Besuchszahlen der letzten zwölf Monate",
      "Zwei Beispiele für Gespräche, die gut gelaufen sind",
    ],
  },
  start: ({ language, record }) => {
    const sections = sectionsOf(record?.preparation ?? []);
    const titles = sections.map(({ title }) => title).filter(Boolean);
    const points = titles.length ? titles : sections.flatMap((section) => section.points);
    return {
      language,
      items: points.slice(0, 30).map((title) => ({
        title: shorten(title, 120),
        note: "",
        who: "",
        minutes: 0,
        kind: "discuss" as const,
      })),
    };
  },
  component: ({ config }) => <Agenda {...config} />,
});

/** The time so many minutes after the beginning. Nothing if that is not a time. */
const clock = (begins: string, minutes: number) => {
  const [, hour, minute] = /^(\d{1,2}):(\d{2})$/.exec(begins.trim()) ?? [];
  if (!hour) return "";
  const all = Number(hour) * 60 + Number(minute) + minutes;
  return [Math.floor(all / 60) % 24, all % 60]
    .map((each) => String(each).padStart(2, "0"))
    .join(":");
};

function Agenda({ begins, goal, items, prepare }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  if (!record) return null;
  const { fields, people } = record;
  const on = String(fields.startsAt ?? fields.on ?? "").slice(0, 10);
  const total = items.reduce((sum, { minutes }) => sum + minutes, 0);
  const kinds: Record<Kind, ["idle" | "busy" | "good", string]> = {
    inform: ["idle", t("Informieren", "Inform")],
    discuss: ["busy", t("Besprechen", "Discuss")],
    decide: ["good", t("Entscheiden", "Decide")],
  };
  let passed = 0;
  return (
    <Sheet
      kicker={t("Tagesordnung", "Agenda")}
      title={record.title}
      facts={[
        [t("Datum", "Date"), on && day(on, "long")],
        [
          t("Uhrzeit", "Time"),
          clock(begins, 0) &&
            (total ? `${clock(begins, 0)} – ${clock(begins, total)}` : clock(begins, 0)),
        ],
        [t("Ort", "Place"), String(fields.location ?? "")],
        [t("Dauer", "Length"), total > 0 && `${total} ${t("Minuten", "minutes")}`],
      ]}
    >
      {people.length > 0 && (
        <Small>{`${t("Mit", "With")} ${people.map(({ name }) => name).join(", ")}`}</Small>
      )}
      {goal && <Note title={t("Am Ende haben wir", "At the end we have")}>{goal}</Note>}
      <Box style={{ marginTop: 10 }}>
        {items.map(({ title, note, who, minutes, kind }, index) => {
          const at = clock(begins, passed);
          passed += minutes;
          return (
            <Row
              key={String(index)}
              together
              style={{
                gap: 14,
                paddingVertical: 11,
                borderTopWidth: index ? 0.6 : 0,
                borderColor: LINE,
              }}
            >
              <Box style={{ width: 52 }}>
                <Text style={{ fontSize: 11.5, fontWeight: 600 }}>{at || `${index + 1}.`}</Text>
                {minutes > 0 && <Small>{`${minutes} min`}</Small>}
              </Box>
              <Box style={{ flex: 1 }}>
                <Text style={{ fontSize: 11.5, fontWeight: 600 }}>{title}</Text>
                {note && (
                  <Text style={{ marginTop: 2 }}>
                    <Inline>{note}</Inline>
                  </Text>
                )}
              </Box>
              <Box style={{ width: 98, gap: 3, paddingTop: 1 }}>
                <Status tone={kinds[kind][0]}>{kinds[kind][1]}</Status>
                {who && <Text style={{ fontSize: 8.5, color: GREY }}>{who}</Text>}
              </Box>
            </Row>
          );
        })}
      </Box>
      {prepare.some(Boolean) && (
        <Box together>
          <Heading>{t("Bitte vorbereiten", "Please prepare")}</Heading>
          <Points kind="check" items={prepare} />
        </Box>
      )}
    </Sheet>
  );
}
