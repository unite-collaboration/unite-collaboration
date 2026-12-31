import {
  Area,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  LABEL,
  Lead,
  sizeFor,
  toneField,
  useTone,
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
    time: line({ en: "Time", de: "Uhrzeit" }, { max: 5 }),
    title: line({ en: "Title", de: "Titel" }, { max: 40 }),
    text: text({ en: "Text", de: "Text" }, { max: 90 }),
    who: line({ en: "Who", de: "Wer" }, { max: 26 }),
  },
);
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 140 }),
  day: day({ en: "Day", de: "Tag" }),
  place: line({ en: "Place", de: "Ort" }, { max: 50 }),
  entries: list({ en: "Programme", de: "Programm" }, entry, { max: 40 }),
  note: line({ en: "At the end", de: "Ganz unten" }, { max: 90 }),
});
type Config = z.output<typeof config>;

export default defineTemplate({
  name: { en: "Programme", de: "Programm" },
  description: {
    en: "What happens when at an event, in A4 to hand out or to put up.",
    de: "Was bei einer Veranstaltung wann passiert, in A4 zum Verteilen oder Aushängen.",
  },
  records: ["meeting", "document"],
  config,
  example: {
    language: "de",
    tone: "blue",
    title: "Ein Tag für den Hafen",
    lead: "Wir hören zu, ordnen und entscheiden. Dazwischen gibt es genug Kaffee.",
    day: "2026-06-12",
    place: "Halle 3, Linz",
    entries: [
      ["09:00", "Ankommen", "Kaffee, Namensschilder und ein Blick aufs Wasser.", ""],
      ["09:30", "Was wir gehört haben", "24 Gespräche in zwanzig Minuten.", "Mira Sommer"],
      ["10:15", "Drei Tische, drei Fragen", "Alle wechseln zweimal.", "Jonas Falk"],
      ["12:00", "Mittag", "Suppe und Brot, bei Sonne draußen.", ""],
      ["13:30", "Zeichnen statt reden", "Aus Ideen werden Skizzen.", "Aylin Berger"],
      ["15:00", "Wir entscheiden", "Was machen wir zuerst, und wer übernimmt es?", "Alle"],
    ].map(([time = "", title = "", text = "", who = ""]) => ({ time, title, text, who })),
    note: "WLAN: hafen-gast. Fragen an Aylin, sie trägt Gelb.",
  },
  start: ({ record, language }) => ({
    language,
    tone: "blue",
    title: shorten(record?.title ?? "", 60),
    day: String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10),
    place: shorten(String(record?.fields.location ?? ""), 50),
    entries: sectionsOf(record?.preparation.length ? record.preparation : (record?.text ?? []))
      .filter(({ title }) => title)
      .slice(0, 40)
      .map(({ title, paragraphs, points }) => ({
        time: "",
        title: shorten(title, 40),
        text: shorten(paragraphs[0] ?? points.join(", "), 90),
        who: "",
      })),
  }),
  component: ({ config }) => <Programme {...config} />,
});

function Programme({ tone, title, lead, day: date, place, entries, note }: Config) {
  const { day } = useAsset();
  const first = title.length > 36 ? 5 : 6;
  const pages = [entries.slice(0, first)];
  for (let at = first; at < entries.length; at += 6) pages.push(entries.slice(at, at + 6));
  const above = [date && day(date, "full"), place].filter(Boolean).join(" · ");
  return pages.map((page, index) => (
    <Canvas key={String(index)} padding={0}>
      <Area tone={tone} style={{ paddingHorizontal: 48, paddingVertical: index ? 22 : 38 }}>
        <Kicker style={{ fontSize: 11 }}>{above}</Kicker>
        <Headline size={index ? 19 : sizeFor(title, 62, 26)}>{title}</Headline>
        {index === 0 && <Lead style={{ marginTop: 14, maxWidth: 400 }}>{lead}</Lead>}
      </Area>
      <Box style={{ paddingHorizontal: 48, paddingTop: 12 }}>
        {page.map((entry, at) => (
          <Entry key={String(at)} {...entry} isFirst={at === 0} />
        ))}
      </Box>
      <Row style={{ position: "absolute", left: 48, right: 48, bottom: 26, gap: 24 }}>
        <Box style={{ flexShrink: 0 }}>
          <Brand size={9} height={18} />
        </Box>
        <Caption size={9} style={{ flex: 1, textAlign: "right" }}>
          {index === pages.length - 1 ? note : ""}
        </Caption>
      </Row>
    </Canvas>
  ));
}

function Entry({ isFirst, ...entry }: Config["entries"][number] & { isFirst: boolean }) {
  const { accent, ink } = useTone();
  const line = isFirst ? {} : { borderTopWidth: 0.8, borderColor: ink };
  return (
    <Row style={{ gap: 20, paddingVertical: 13, ...line }}>
      {entry.time !== "" && (
        <Box style={{ width: 88, flexShrink: 0 }}>
          <Headline size={25} style={{ color: accent }}>
            {entry.time}
          </Headline>
        </Box>
      )}
      <Box style={{ flex: 1, gap: 4 }}>
        <Headline size={17}>{entry.title}</Headline>
        <Text style={{ fontSize: 12, lineHeight: 1.35 }}>{entry.text}</Text>
      </Box>
      <Text style={{ width: 88, fontFamily: LABEL, fontSize: 9.5, lineHeight: 1.3, marginTop: 6 }}>
        {entry.who}
      </Text>
    </Row>
  );
}
