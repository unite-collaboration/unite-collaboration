import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Photo,
  Points,
  PullQuote,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  image,
  language,
  line,
  list,
  mm,
  QrCode,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const panel = group(
  { en: "Panel", de: "Seite" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 40 }),
    text: text({ en: "Text", de: "Text" }, { max: 320 }),
    points: list({ en: "Points", de: "Punkte" }, line({ en: "Point", de: "Punkt" }, { max: 70 }), {
      max: 4,
    }),
  },
);
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 100 }),
  picture: image({ en: "Picture", de: "Bild" }),
  quote: text({ en: "Quote on the flap", de: "Zitat auf der Klappe" }, { max: 140 }),
  name: line({ en: "Who said it", de: "Wer es gesagt hat" }, { max: 50 }),
  inside: image({ en: "Picture inside", de: "Bild innen" }),
  panels: list({ en: "Inside", de: "Innen" }, panel, { max: 3 }),
  link: line({ en: "Link, as a code to scan", de: "Link, als Code zum Scannen" }, { max: 200 }),
});

export default defineTemplate({
  name: { en: "Folder", de: "Folder" },
  description: {
    en: "A leaflet with six panels, folded twice to a third of A4. Small lines show where to fold.",
    de: "Ein Folder mit sechs Seiten, zweimal gefaltet auf ein Drittel A4. Kleine Striche zeigen die Falze.",
  },
  records: ["document", "company"],
  config,
  example: {
    language: "de",
    tone: "green",
    kicker: "Hafen & Söhne",
    title: "Mehr als ein Laden",
    lead: "Was wir tun, für wen, und wann du uns findest.",
    picture: "",
    quote: "Ich komme, weil man mich hier kennt.",
    name: "Kundin, 58",
    inside: "",
    panels: [
      {
        title: "Wer wir sind",
        text: "Seit drei Generationen verkaufen wir am Hafen, was man für Haus und Boot braucht. Vor allem aber hören wir zu.\n\nDie meisten kommen **wegen der Menschen**, nicht wegen der Preise. Das soll so bleiben.",
        points: [],
      },
      {
        title: "Was wir tun",
        text: "Wer nicht weiß, was er sucht, ist bei uns richtig.",
        points: ["Beratung am Tisch beim Fenster", "Reparatur im Haus", "Lieferung in Linz"],
      },
      {
        title: "Wann wir da sind",
        text: "Dienstag bis Freitag\n9 bis 18 Uhr\n\nSamstag\n9 bis 14 Uhr\n\nIm Sommer samstags länger, solange die Sonne scheint.",
        points: [],
      },
    ],
    link: "https://hafen.example",
  },
  start: ({ record, language }) => {
    const sections = sectionsOf(record?.text ?? []);
    return {
      language,
      tone: "green",
      title: shorten(record?.title ?? "", 60),
      lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 100),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      quote: shorten(sections.flatMap(({ quotes }) => quotes)[0] ?? "", 140),
      panels: sections
        .filter(({ title, paragraphs, points }) => title && (paragraphs[0] || points[0]))
        .slice(0, 3)
        .map(({ title, paragraphs, points }) => ({
          title: shorten(title, 40),
          text: shorten(paragraphs.join("\n\n"), 320),
          points: points.slice(0, 4).map((point) => shorten(point, 70)),
        })),
    };
  },
  component: ({ config }) => <Folder {...config} />,
});

/** The panel that is folded in is 3 mm narrower. */
const [NARROW, WIDE] = [mm(97), mm(100)];
const side = { height: 595, paddingHorizontal: 28, paddingVertical: 36 };
function Folder({ tone, title, panels, link, ...props }: z.output<typeof config>) {
  const { own } = useAsset();
  const isShort = panels.every(({ text, points }) => (text + points.join("")).length < 220);
  return (
    <>
      <Canvas orientation="landscape" padding={0}>
        <Row>
          <Area tone="ochre" style={{ ...side, width: NARROW, justifyContent: "flex-end" }}>
            <PullQuote words={props.quote} name={props.name} size={26} />
          </Area>
          <Box style={{ ...side, width: WIDE, justifyContent: "flex-end" }}>
            <QrCode value={link} size={76} style={{ marginBottom: 18 }} />
            <Headline size={15}>{own.name}</Headline>
            <Caption size={9.5} style={{ marginTop: 6 }}>
              {[...own.address, "", own.phone, own.email, own.website].join("\n")}
            </Caption>
          </Box>
          <Area tone={tone} style={{ width: WIDE, height: 595 }}>
            <Photo
              src={props.picture}
              seed={title}
              columns={5}
              rows={5}
              style={{ width: WIDE, height: WIDE }}
            />
            <Box style={{ flex: 1, paddingHorizontal: 28, paddingTop: 26, paddingBottom: 30 }}>
              <Kicker style={{ fontSize: 10.5 }}>{props.kicker}</Kicker>
              <Headline size={sizeFor(title, 36, 30)}>{title}</Headline>
              <Lead size={14}>{props.lead}</Lead>
              <Box style={{ flex: 1 }} />
              <Brand size={10} height={22} />
            </Box>
          </Area>
        </Row>
        <Folds at={[97, 197]} />
      </Canvas>
      <Canvas orientation="landscape" padding={0}>
        <Area tone={tone}>
          <Photo
            src={props.inside}
            seed={`${title} 2`}
            columns={isShort ? 14 : 21}
            rows={3}
            style={{ width: "100%", height: isShort ? 180 : 120 }}
          />
        </Area>
        <Row>
          {panels.map((panel, index) => (
            <Box key={String(index)} style={{ width: index === 2 ? NARROW : WIDE, padding: 28 }}>
              <Headline size={sizeFor(panel.title, 30, 24)} style={{ marginBottom: 12 }}>
                {panel.title}
              </Headline>
              <Body size={isShort ? 14 : 12}>{panel.text}</Body>
              <Box style={{ marginTop: 14 }}>
                <Points items={panel.points} size={isShort ? 14 : 12} />
              </Box>
            </Box>
          ))}
        </Row>
        <Folds at={[100, 200]} />
      </Canvas>
    </>
  );
}

function Folds({ at }: { at: number[] }) {
  const { ink } = useTone();
  return at.flatMap((x) =>
    (["top", "bottom"] as const).map((edge) => (
      <Box
        key={`${x}${edge}`}
        style={{
          position: "absolute",
          left: mm(x),
          [edge]: 0,
          width: 0.8,
          height: 8,
          backgroundColor: ink,
        }}
      />
    )),
  );
}
