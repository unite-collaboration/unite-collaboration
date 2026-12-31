import {
  Area,
  Body,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Pages,
  Photo,
  Portrait,
  PullQuote,
  RecordText,
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  image,
  language,
  line,
  mm,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Magazine article", de: "Magazinartikel" },
  description: {
    en: "A document as a story in a magazine: an opening page with a large picture, then the text with quotes.",
    de: "Ein Dokument als Geschichte im Magazin: ein Aufmacher mit großem Bild, danach der Text mit Zitaten.",
  },
  records: ["document"],
  needsRecord: true,
  config: z.strictObject({
    language: language(),
    kicker: line({ en: "Section", de: "Rubrik" }, { max: 40 }),
    title: line({ en: "Title", de: "Titel" }, { max: 80 }),
    lead: text({ en: "Introduction", de: "Vorspann" }, { max: 260 }),
    author: line({ en: "Written by", de: "Text von" }, { max: 50 }),
    about: text({ en: "About the author", de: "Über die Autorin" }, { max: 220 }),
    portrait: image({ en: "Face", de: "Gesicht" }),
    picture: image({ en: "Picture", de: "Bild" }),
    caption: line({ en: "About the picture", de: "Zum Bild" }, { max: 100 }),
    quote: text({ en: "Large quote", de: "Großes Zitat" }, { max: 160 }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    kicker: "Reportage",
    title: "Der Tisch am Fenster",
    lead: "Am Linzer Hafen gibt es einen Laden, in den Menschen gehen, obwohl sie nichts brauchen. Wir wollten wissen, warum, und haben uns vier Wochen lang dazugesetzt.",
    author: "Aylin Berger",
    about:
      "forscht im Studio Nordlicht dazu, warum Menschen Orte mögen. Für diesen Text hat sie 24 Gespräche geführt und sehr viel Kaffee getrunken.",
    portrait: "",
    picture: "",
    caption: "Samstag, kurz nach neun: Die ersten beiden Stühle sind schon besetzt.",
    quote: "Hier fragt mich jemand, was aus dem Regal geworden ist.",
    tone: "red",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    return {
      language,
      title: shorten(record?.title ?? "", 80),
      lead: shorten(sections[0]?.paragraphs[0] ?? "", 260),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      quote: "",
      tone: "red",
    };
  },
  component: ({ config }) => {
    const { record, t } = useAsset();
    const { kicker, title, lead, author, about, picture, quote, tone } = config;
    return (
      <>
        <Canvas tone={tone} padding={0}>
          <Box style={{ height: mm(297) }}>
            <Photo
              src={picture}
              seed={title + kicker}
              columns={7}
              rows={10}
              style={{ position: "absolute", top: 0, left: 0, width: mm(210), height: mm(297) }}
            />
            <Area
              tone={tone}
              style={{ position: "absolute", left: 0, bottom: 56, width: 500, padding: 40 }}
            >
              <Kicker style={{ fontSize: 11 }}>{kicker}</Kicker>
              <Headline size={sizeFor(title, 76, 30)}>{title}</Headline>
              <Lead size={16} style={{ marginTop: 16 }}>
                {lead}
              </Lead>
              <Caption size={10} style={{ marginTop: 16 }}>
                {author && `${t("Text", "Words")}: ${author}`}
              </Caption>
            </Area>
          </Box>
        </Canvas>
        <Pages tone="white" running={title}>
          {quote && (
            <Box style={{ marginBottom: 18 }}>
              <PullQuote words={quote} size={34} />
              <Rule thick />
            </Box>
          )}
          <RecordText blocks={record?.text ?? []} />
          <Caption style={{ marginTop: 18 }}>
            {config.caption && `${t("Bild am Anfang", "Opening picture")}: ${config.caption}`}
          </Caption>
          {author && about && (
            <Box together style={{ marginTop: 22 }}>
              <Rule style={{ marginBottom: 14 }} />
              <Row style={{ gap: 14, alignItems: "center" }}>
                <Portrait src={config.portrait} name={author} size={54} />
                <Box style={{ flex: 1 }}>
                  <Body size={10.5}>{`**${author}** ${about}`}</Body>
                </Box>
              </Row>
            </Box>
          )}
        </Pages>
      </>
    );
  },
});
