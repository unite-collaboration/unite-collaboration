import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Numbers,
  Pattern,
  Photo,
  Points,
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
  mm,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "One-pager", de: "One-Pager" },
  description: {
    en: "An idea, a project or a company on a single page: what it is, why it matters and what comes next.",
    de: "Eine Idee, ein Projekt oder ein Unternehmen auf einer Seite: was es ist, warum es zählt und was als Nächstes kommt.",
  },
  records: ["document", "project", "idea", "company"],
  config: z.strictObject({
    language: language(),
    kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 150 }),
    text: text({ en: "Text", de: "Text" }, { max: 520 }),
    points: list({ en: "Points", de: "Punkte" }, line({ en: "Entry", de: "Punkt" }, { max: 90 }), {
      max: 4,
    }),
    numbers: list(
      { en: "Numbers", de: "Zahlen" },
      group(
        { en: "Number", de: "Zahl" },
        {
          value: line({ en: "Number", de: "Zahl" }, { max: 8 }),
          label: line({ en: "What it is", de: "Was sie sagt" }, { max: 60 }),
        },
      ),
      { max: 4 },
    ),
    next: text({ en: "What comes next", de: "Wie es weitergeht" }, { max: 140 }),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    kicker: "Bonfrage",
    title: "Eine Frage auf jedem Kassenbon",
    lead: "Kleine Läden erfahren jede Woche, was ihre Kundschaft wirklich denkt.",
    text: "Unten auf dem Bon steht eine Frage. Wer mag, hält das Handy auf den Code und antwortet mit einem Tippen. Am Montag liegt ein Blatt im Laden, auf dem steht, was gesagt wurde und was sich daraus machen lässt.",
    points: [
      "Läuft mit jeder Kasse, die einen Bon druckt",
      "200 geprüfte Fragen, oder eine eigene",
      "Keine App, keine Namen, keine Adressen",
    ],
    numbers: [
      { value: "12", label: "Läden in Wien und Linz testen seit Oktober" },
      { value: "1.240", label: "Antworten in einer Woche" },
      { value: "19 €", label: "pro Laden und Monat" },
    ],
    next: "Wir suchen zwanzig Läden für den Sommer. Einrichten dauert zehn Minuten.",
    picture: "",
    tone: "ochre",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const paragraphs = sections.flatMap((section) => section.paragraphs);
    return {
      language,
      title: shorten(record?.title ?? "", 60),
      lead: shorten(String(record?.fields.need ?? "") || (paragraphs[0] ?? ""), 150),
      text: shorten(paragraphs.slice(1).join(" "), 520),
      points: sections
        .flatMap(({ points }) => points)
        .slice(0, 4)
        .map((point) => shorten(point, 90)),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "ochre",
    };
  },
  component: ({ config }) => {
    const { own, t } = useAsset();
    const { title, kicker, lead, points, numbers, next, picture, tone } = config;
    // The picture takes what the words leave, so the more there are, the flatter it is.
    const letters = lead.length + config.text.length + points.join("").length;
    const rows = Math.max(2, Math.round((title.length > 40 ? 9 : 9.6) - letters / 170));
    return (
      <Canvas padding={0}>
        <Row style={{ height: mm(297) }}>
          <Box style={{ width: 392, padding: 40, paddingRight: 34 }}>
            <Photo
              src={picture}
              seed={title}
              columns={6}
              rows={rows}
              style={{ flex: 1, minHeight: 60, marginBottom: 24 }}
            />
            <Kicker>{kicker}</Kicker>
            <Headline size={sizeFor(title, 46, 34)}>{title}</Headline>
            <Lead size={14}>{lead}</Lead>
            <Box style={{ marginTop: 16, gap: 16 }}>
              <Body size={10.5}>{config.text}</Body>
              <Points items={points} size={10.5} gap={5} />
            </Box>
          </Box>
          <Area tone={tone} style={{ flex: 1, padding: 28, paddingTop: 40, paddingBottom: 40 }}>
            <Brand size={11} />
            <Box style={{ flex: 1, justifyContent: "center", marginVertical: 24 }}>
              {numbers.length ? (
                <Numbers
                  items={numbers}
                  perRow={1}
                  size={numbers.some(({ value }) => value.length > 5) ? 27 : 46}
                />
              ) : (
                <Pattern seed={title + kicker} columns={3} rows={13} style={{ flex: 1 }} />
              )}
            </Box>
            {next && (
              <Box>
                <Kicker>{t("Wie es weitergeht", "What comes next")}</Kicker>
                <Body size={11}>{next}</Body>
              </Box>
            )}
            <Caption style={{ marginTop: 12 }}>
              {[own.email, own.phone, own.website].filter(Boolean).join("\n")}
            </Caption>
          </Area>
        </Row>
      </Canvas>
    );
  },
});
