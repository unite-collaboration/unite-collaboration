import {
  Area,
  Brand,
  Canvas,
  Headline,
  Kicker,
  LABEL,
  Lead,
  Photo,
  Rule,
  toneField,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  image,
  language,
  line,
  QrCode,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 50 }),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 120 }),
  picture: image({ en: "Picture", de: "Bild" }),
  day: day({ en: "Day", de: "Tag" }),
  time: line({ en: "Time", de: "Uhrzeit" }, { max: 32 }),
  place: line({ en: "Place", de: "Ort" }, { max: 36 }),
  address: line({ en: "Address", de: "Adresse" }, { max: 50 }),
  note: line({ en: "Entry and tickets", de: "Eintritt und Karten" }, { max: 60 }),
  link: line({ en: "Link, as a code to scan", de: "Link, als Code zum Scannen" }, { max: 200 }),
});

export default defineTemplate({
  name: { en: "Event poster", de: "Veranstaltungsplakat" },
  description: {
    en: "An A3 poster with a large title, a picture, and when and where it is.",
    de: "Ein Plakat in A3 mit großem Titel, einem Bild und allem zu Zeit und Ort.",
  },
  records: ["meeting"],
  config,
  example: {
    language: "de",
    tone: "red",
    kicker: "Offener Abend",
    title: "Was sucht ihr am Hafen?",
    lead: "24 Gespräche, drei Überraschungen und ein langer Tisch, an dem alle Platz haben.",
    picture: "",
    day: "2026-06-12",
    time: "18 bis 22 Uhr",
    place: "Halle 3",
    address: "Uferstraße 48, 4020 Linz",
    note: "Eintritt frei, bitte anmelden",
    link: "https://hafen.example/abend",
  },
  start: ({ record, language }) => ({
    language,
    tone: "red",
    title: (record?.title ?? "").slice(0, 60),
    day: String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10),
    place: String(record?.fields.location ?? "").slice(0, 36),
  }),
  component: ({ config }) => <Poster {...config} />,
});

function Poster({ title, tone, link, ...props }: z.output<typeof config>) {
  const { day } = useAsset();
  // Words of up to twelve letters are not cut, so the longest one decides as well.
  const longest = Math.max(1, ...title.split(/[\s-]+/).map(({ length }) => Math.min(12, length)));
  const size = title.length > 42 ? 68 : title.length > 28 ? 94 : 116;
  return (
    <Canvas size="A3" tone={tone} padding={0}>
      <Photo
        src={props.picture}
        seed={title}
        columns={12}
        rows={6}
        style={{ width: "100%", height: 421 }}
      />
      <Box style={{ height: 769, paddingHorizontal: 56, paddingTop: 42, paddingBottom: 48 }}>
        <Kicker style={{ fontSize: 20, marginBottom: 10 }}>{props.kicker}</Kicker>
        <Headline size={Math.min(size, 1_100 / longest)}>{title}</Headline>
        <Lead size={24} style={{ marginTop: 20, maxWidth: 660 }}>
          {props.lead}
        </Lead>
        <Box style={{ flex: 1 }} />
        <Rule thick />
        <Row style={{ paddingVertical: 22, gap: 30, minHeight: 130 }}>
          <Fact large={props.day && day(props.day, "full")} small={props.time} />
          <Fact large={props.place} small={props.address} />
          {link !== "" && (
            <Area tone="paper" style={{ padding: 8 }}>
              <QrCode value={link} size={84} />
            </Area>
          )}
        </Row>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 30 }}>
          <Brand size={16} height={34} />
          <Text style={{ fontFamily: LABEL, fontSize: 16, lineHeight: 1.2 }}>{props.note}</Text>
        </Row>
      </Box>
    </Canvas>
  );
}

const Fact = ({ large, small }: { large: string; small: string }) => (
  <Box style={{ flex: 1 }}>
    <Headline size={28}>{large}</Headline>
    <Text style={{ fontFamily: LABEL, fontSize: 17, lineHeight: 1.3, marginTop: 8 }}>{small}</Text>
  </Box>
);
