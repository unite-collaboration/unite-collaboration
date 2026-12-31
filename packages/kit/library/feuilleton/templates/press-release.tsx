import {
  Area,
  Body,
  Caption,
  Headline,
  Lead,
  Pages,
  PullQuote,
  Rule,
  sizeFor,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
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
  name: { en: "Press release", de: "Pressemitteilung" },
  description: {
    en: "News for the press with everything editors look for: day, place, quote, about you and whom to call.",
    de: "Eine Nachricht für die Presse mit allem, was Redaktionen suchen: Tag, Ort, Zitat, über euch und wen man anruft.",
  },
  records: ["document"],
  config: z.strictObject({
    language: language(),
    day: day({ en: "Day", de: "Tag" }),
    embargo: line(
      { en: "Not before", de: "Sperrfrist" },
      {
        max: 50,
        hint: { en: "Empty if it can be used at once", de: "Leer, wenn sofort verwendbar" },
      },
    ),
    place: line({ en: "Place", de: "Ort" }, { max: 40 }),
    title: line({ en: "Headline", de: "Schlagzeile" }, { max: 110 }),
    lead: text(
      { en: "The news in two sentences", de: "Die Nachricht in zwei Sätzen" },
      { max: 320 },
    ),
    text: text({ en: "Text", de: "Text" }, { max: 3_000 }),
    quote: text({ en: "Quote", de: "Zitat" }, { max: 260 }),
    quoted: line({ en: "Who said it", de: "Von wem" }, { max: 80 }),
    about: text({ en: "About us", de: "Über uns" }, { max: 600 }),
    contact: line({ en: "Contact", de: "Kontakt" }, { max: 60 }),
    pictures: line(
      { en: "Pictures", de: "Bilder" },
      { max: 90, hint: { en: "Where to find them", de: "Wo man sie findet" } },
    ),
  }),
  example: {
    language: "de",
    day: "2026-04-16",
    embargo: "",
    place: "Wien",
    title: "Studio Nordlicht eröffnet die erste Fragestube Österreichs",
    lead: "Ab 16. April kann in der Lindengasse 12 jede und jeder eine Frage stellen, auf die es keine schnelle Antwort gibt. Der Eintritt ist frei.",
    text: "Die Fragestube ist ein Raum von 40 Quadratmetern mit einem langen Tisch. Wer kommt, schreibt eine Frage an die Wand. Wer schon da ist, erzählt, was ihm dazu einfällt. Beraten wird nicht.\n\nDie Idee stammt aus einer Befragung am Linzer Hafen. Dort hatte das Studio zwei Stühle an ein Fenster gestellt, um mit der Kundschaft eines Ladens zu sprechen. Nach vier Wochen kamen Menschen, die gar nichts kaufen wollten.\n\nDie Fragestube hat jeden Donnerstag von 17 bis 21 Uhr geöffnet, vorerst bis Ende Oktober. Eine Anmeldung ist nicht nötig.",
    quote: "Wir haben gemerkt: Viele Menschen werden den ganzen Tag beraten und nie gefragt.",
    quoted: "Aylin Berger, Gründerin von Studio Nordlicht",
    about:
      "Studio Nordlicht forscht und gestaltet für Orte, an denen Menschen einander begegnen: Läden, Bibliotheken, Wartezimmer. Das Studio arbeitet mit sieben Menschen in Wien.",
    contact: "Jonas Falk, Presse",
    pictures: "Druckfähige Bilder: nordlicht.example/presse",
  },
  start: ({ record, own, today, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const [lead = "", ...rest] = sections.flatMap(({ paragraphs }) => paragraphs);
    return {
      language,
      day: today,
      place: (own.address.at(-1) ?? "").replace(/^[A-Z-]*\d[\d ]*/, "").slice(0, 40),
      title: shorten(record?.title ?? "", 110),
      lead: shorten(lead, 320),
      text: shorten(rest.join(" "), 3_000),
      quote: shorten(sections.flatMap(({ quotes }) => quotes)[0] ?? "", 260),
    };
  },
  component: ({ config }) => {
    const { own, t, day: write } = useAsset();
    const { embargo, place, title, lead, quote, quoted, about, contact, pictures } = config;
    const dateline = [place, config.day && write(config.day, "long")].filter(Boolean).join(", ");
    return (
      <Pages tone="white" running={dateline}>
        <Area
          tone="ink"
          style={{
            marginHorizontal: -mm(24),
            marginBottom: 30,
            paddingHorizontal: mm(24),
            paddingVertical: 14,
          }}
        >
          <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
            <Headline size={24} style={{ flexShrink: 0 }}>
              {t("Pressemitteilung", "Press release")}
            </Headline>
            <Caption size={9} style={{ flex: 1, marginLeft: 20, textAlign: "right" }}>
              {embargo
                ? `${t("Sperrfrist", "Not before")}: ${embargo}`
                : t("Zur sofortigen Verwendung", "For immediate release")}
            </Caption>
          </Row>
        </Area>
        <Headline size={sizeFor(title, 38, 66)}>{title}</Headline>
        <Lead size={15}>{lead}</Lead>
        <Box style={{ marginTop: 18 }}>
          <Body>{[dateline && `**${dateline}.**`, config.text].filter(Boolean).join(" ")}</Body>
        </Box>
        <PullQuote words={quote} name={quoted} size={20} />
        <Box together style={{ marginTop: 16 }}>
          <Rule thick style={{ marginBottom: 14 }} />
          <Row style={{ gap: 24 }}>
            <Box style={{ flex: 1.4 }}>
              {about && (
                <>
                  <Headline size={14} style={{ marginBottom: 5 }}>
                    {t(`Über ${own.name}`, `About ${own.name}`)}
                  </Headline>
                  <Body size={10}>{about}</Body>
                </>
              )}
            </Box>
            <Box style={{ flex: 1 }}>
              <Headline size={14} style={{ marginBottom: 5 }}>
                {t("Für Rückfragen", "Press contact")}
              </Headline>
              <Body size={10}>{[contact, own.phone, own.email].filter(Boolean).join("\n")}</Body>
              <Caption style={{ marginTop: 6 }}>{pictures}</Caption>
            </Box>
          </Row>
        </Box>
      </Pages>
    );
  },
});
