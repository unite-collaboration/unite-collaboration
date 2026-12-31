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
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  image,
  language,
  line,
  list,
  QrCode,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const point = group(
  { en: "Point", de: "Punkt" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 34 }),
    text: text({ en: "Text", de: "Text" }, { max: 110 }),
  },
);
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Title", de: "Titel" }, { max: 48 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 80 }),
  picture: image({ en: "Picture", de: "Bild" }),
  back: line({ en: "Title on the back", de: "Titel auf der Rückseite" }, { max: 40 }),
  points: list({ en: "Points", de: "Punkte" }, point, { max: 4 }),
  call: line({ en: "What to do now", de: "Was jetzt zu tun ist" }, { max: 60 }),
  link: line({ en: "Link, as a code to scan", de: "Link, als Code zum Scannen" }, { max: 200 }),
});

export default defineTemplate({
  name: { en: "Flyer", de: "Flyer" },
  description: {
    en: "Two sides in A5: a large title and a picture in front, the reasons and a code on the back.",
    de: "Zwei Seiten in A5: vorne großer Titel und Bild, hinten die Gründe und ein Code.",
  },
  records: ["document", "project"],
  config,
  example: {
    language: "de",
    tone: "red",
    kicker: "Ab 1. Juli am Hafen",
    title: "Setz dich, wir reden.",
    lead: "Beratung ohne Termin, ohne Eile und ohne Kassa.",
    picture: "",
    back: "Ein Tisch, zwei Stühle",
    points: [
      { title: "Komm, wann du magst", text: "Dienstag bis Samstag, von neun bis achtzehn Uhr." },
      { title: "Frag, was du willst", text: "Wir sagen auch, wenn du etwas nicht brauchst." },
      {
        title: "Nimm jemanden mit",
        text: "Zu zweit fällt einem mehr ein. Kaffee gibt es für alle.",
      },
    ],
    call: "Lieber mit Termin? Hier geht es schneller.",
    link: "https://hafen.example/termin",
  },
  start: ({ record, language }) => {
    const sections = sectionsOf(record?.text ?? []);
    return {
      language,
      tone: "red",
      title: shorten(record?.title ?? "", 48),
      lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 80),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      points: sections
        .filter(({ title, paragraphs, points }) => title && (paragraphs[0] || points[0]))
        .slice(0, 4)
        .map(({ title, paragraphs, points }) => ({
          title: shorten(title, 34),
          text: shorten(paragraphs[0] ?? points.join(". "), 110),
        })),
    };
  },
  component: ({ config }) => <Flyer {...config} />,
});

function Flyer({ tone, title, points, call, link, ...props }: z.output<typeof config>) {
  const { own } = useAsset();
  const contact = [own.name, ...own.address, own.phone, own.website].filter(Boolean).join(" · ");
  return (
    <>
      <Canvas size="A5" padding={0}>
        <Area
          tone={tone}
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: 290,
            height: 290,
            borderTopLeftRadius: 290,
            overflow: "hidden",
          }}
        >
          <Photo src={props.picture} seed={title} columns={5} rows={5} style={{ height: 290 }} />
        </Area>
        <Box style={{ height: 595, padding: 32 }}>
          <Kicker style={{ fontSize: 12, marginBottom: 10 }}>{props.kicker}</Kicker>
          <Headline size={sizeFor(title, 50, 30)}>{title}</Headline>
          <Lead size={16} style={{ marginTop: 12, maxWidth: 270 }}>
            {props.lead}
          </Lead>
          <Box style={{ flex: 1 }} />
          <Box style={{ maxWidth: 88 }}>
            <Brand size={9} height={20} />
          </Box>
        </Box>
      </Canvas>
      <Canvas size="A5" tone={tone} padding={0}>
        <Box style={{ height: 595, padding: 32 }}>
          <Headline size={sizeFor(props.back, 40, 34)}>{props.back}</Headline>
          <Box style={{ marginTop: 16, gap: points.length > 3 ? 10 : 16 }}>
            {points.map((point, index) => (
              <Box key={String(index)}>
                <Rule style={{ marginBottom: 9 }} />
                <Headline size={17} style={{ marginBottom: 3 }}>
                  {point.title}
                </Headline>
                <Body size={12}>{point.text}</Body>
              </Box>
            ))}
          </Box>
          <Box style={{ flex: 1 }} />
          <Row style={{ gap: 18, alignItems: "center", marginBottom: 16 }}>
            {link !== "" && (
              <Area tone="paper" style={{ padding: 8 }}>
                <QrCode value={link} size={72} />
              </Area>
            )}
            <Box style={{ flex: 1 }}>
              <Headline size={18}>{call}</Headline>
            </Box>
          </Row>
          <Caption>{contact}</Caption>
        </Box>
      </Canvas>
    </>
  );
}
