import {
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Pages,
  Pattern,
  Points,
  RecordText,
  Rule,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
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

export default defineTemplate({
  name: { en: "White paper", de: "Whitepaper" },
  description: {
    en: "A document as something to hand out: cover, summary, contents and its whole text.",
    de: "Ein Dokument zum Weitergeben: Titelseite, Zusammenfassung, Inhalt und der ganze Text.",
  },
  records: ["document"],
  needsRecord: true,
  config: z.strictObject({
    language: language(),
    kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 50 }),
    title: line({ en: "Title", de: "Titel" }, { max: 100 }),
    lead: text({ en: "Below it", de: "Darunter" }, { max: 180 }),
    author: line({ en: "Written by", de: "Geschrieben von" }, { max: 70 }),
    summary: list(
      { en: "In short", de: "Kurz gesagt" },
      text({ en: "Entry", de: "Punkt" }, { max: 180 }),
      { max: 5 },
    ),
    tone: toneField(),
  }),
  example: {
    language: "de",
    kicker: "Whitepaper 04, Frühling 2026",
    title: "Was Menschen am Hafen suchen",
    lead: "24 Gespräche darüber, warum jemand wiederkommt, und was kleine Läden daraus lernen können.",
    author: "Aylin Berger und Jonas Falk",
    summary: [
      "Menschen kommen wegen der Beratung wieder, nicht wegen der Preise.",
      "Unklare Öffnungszeiten kosten mehr Besuche als eine schlechte Lage.",
      "Drei kleine Änderungen reichen, um das zu prüfen.",
    ],
    tone: "green",
  },
  start: ({ record, own, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    return {
      language,
      kicker: "Whitepaper",
      title: shorten(record?.title ?? "", 100),
      lead: shorten(sections[0]?.paragraphs[0] ?? "", 180),
      author: own.name.slice(0, 70),
      summary: (sections.find(({ points }) => points.length)?.points ?? [])
        .slice(0, 5)
        .map((point) => shorten(point, 180)),
      tone: "green",
    };
  },
  component: ({ config }) => {
    const { record, own, t } = useAsset();
    const { kicker, title, lead, author, summary, tone } = config;
    const text = record?.text ?? [];
    const contents = sectionsOf(text)
      .map((section) => section.title)
      .filter(Boolean);
    return (
      <>
        <Canvas tone={tone} padding={48}>
          <Brand size={13} />
          <Box style={{ marginTop: 70 }}>
            <Kicker style={{ fontSize: 10.5, marginBottom: 12 }}>{kicker}</Kicker>
            <Headline size={sizeFor(title, 74, 26)}>{title}</Headline>
            <Lead size={18} style={{ marginTop: 20, maxWidth: 400 }}>
              {lead}
            </Lead>
          </Box>
          <Box style={{ flex: 1 }} />
          <Pattern
            seed={title}
            columns={12}
            rows={3}
            style={{ height: 149, marginHorizontal: -48, marginBottom: 22 }}
          />
          <Row style={{ justifyContent: "space-between" }}>
            <Caption size={10}>{author}</Caption>
            <Caption size={10}>{own.website}</Caption>
          </Row>
        </Canvas>
        <Pages running={shorten(title, 80)}>
          {summary.some(Boolean) && (
            <Box style={{ marginBottom: 34 }}>
              <Headline size="m" style={{ marginBottom: 14 }}>
                {t("Kurz gesagt", "In short")}
              </Headline>
              <Points items={summary} size={14} gap={10} />
            </Box>
          )}
          {contents.length > 1 && <Contents titles={contents} />}
        </Pages>
        {text.length > 0 && (
          <Pages running={shorten(title, 80)}>
            <RecordText blocks={text} />
          </Pages>
        )}
      </>
    );
  },
});

function Contents({ titles }: { titles: string[] }) {
  const { accent } = useTone();
  const { t } = useAsset();
  return (
    <Box>
      <Kicker>{t("Inhalt", "Contents")}</Kicker>
      {titles.map((title, index) => (
        <Box key={String(index)} together>
          <Rule />
          <Row style={{ gap: 14, paddingVertical: 9, alignItems: "center" }}>
            <Headline size={22} style={{ width: 34, color: accent }}>
              {String(index + 1)}
            </Headline>
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 1.3 }}>{title}</Text>
          </Row>
        </Box>
      ))}
    </Box>
  );
}
