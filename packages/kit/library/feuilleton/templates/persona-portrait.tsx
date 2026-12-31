import {
  Area,
  Body,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  Lead,
  Photo,
  Points,
  Rule,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  Inline,
  image,
  language,
  line,
  list,
  mm,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const points = (en: string, de: string) =>
  list({ en, de }, line({ en: "Entry", de: "Punkt" }, { max: 50 }), { max: 4 });

export default defineTemplate({
  name: { en: "Portrait of a target group", de: "Zielgruppen-Porträt" },
  description: {
    en: "Introduces the people you work for as one person, with original quotes, needs and what gets in the way.",
    de: "Stellt die Menschen vor, für die ihr arbeitet, als eine Person, mit Originalzitaten, Bedürfnissen und Hürden.",
  },
  records: ["document", "contact"],
  config: z.strictObject({
    language: language(),
    name: line({ en: "Name", de: "Name" }, { max: 24 }),
    about: line({ en: "Age, work, place", de: "Alter, Beruf, Ort" }, { max: 70 }),
    lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 150 }),
    text: text({ en: "Everyday life", de: "Alltag" }, { max: 340 }),
    quotes: list(
      { en: "Original quotes", de: "Originalzitate" },
      text({ en: "Quote", de: "Zitat" }, { max: 80 }),
      { max: 3 },
    ),
    needs: points("Needs", "Braucht"),
    hurdles: points("What gets in the way", "Was im Weg steht"),
    reach: points("Where to reach them", "So erreicht man sie"),
    source: line({ en: "Based on", de: "Grundlage" }, { max: 100 }),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    name: "Renate",
    about: "58, Buchhalterin, zehn Minuten vom Hafen",
    lead: "Könnte alles im Netz bestellen. Kommt trotzdem jeden zweiten Samstag.",
    text: "Renate repariert lieber, als neu zu kaufen. Sie kommt mit einer Schraube in der Tasche und einer Frage im Kopf. Dass sie danach noch zwanzig Minuten bleibt, plant sie nie, aber es passiert immer.",
    quotes: [
      "Ich komme, weil man mich hier kennt.",
      "Wenn ich erst suchen muss, wann offen ist, bestelle ich es eben.",
      "Verkaufen soll mir niemand was. Aber fragen darf man mich.",
    ],
    needs: [
      "Jemanden, der sich auskennt und Zeit hat",
      "Öffnungszeiten, auf die Verlass ist",
      "Das Gefühl, nicht zu stören",
    ],
    hurdles: ["Verschiedene Zeiten im Netz und an der Tür", "Schlangen am Samstagvormittag"],
    reach: ["Tafel am Eingang", "Gespräch an der Kasse", "Aushang in der Bäckerei nebenan"],
    source: "24 Interviews im März 2026. Renate gibt es nicht, ihre Sätze schon.",
    picture: "",
    tone: "ochre",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const paragraphs = sections.flatMap((section) => section.paragraphs);
    // Only what stands below a heading that says so.
    const below = (heading: RegExp) =>
      (sections.find(({ title }) => heading.test(title))?.points ?? [])
        .slice(0, 4)
        .map((point) => shorten(point, 50));
    const isContact = record?.type === "contact";
    return {
      language,
      name: isContact ? shorten(record.title.split(" ")[0] ?? "", 24) : "",
      about: isContact
        ? shorten([record.contact?.role, record.company?.name].filter(Boolean).join(", "), 70)
        : shorten(record?.title ?? "", 70),
      lead: shorten(paragraphs[0] ?? "", 150),
      text: shorten(paragraphs.slice(1).join(" "), 340),
      quotes: sections
        .flatMap(({ quotes }) => quotes)
        .slice(0, 3)
        .map((quote) => shorten(quote, 80)),
      needs: below(/brauch|bedürf|wünsch|need|want/i),
      hurdles: below(/hürd|hinder|stör|problem|hurdle|barrier/i),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "ochre",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { name, about, quotes, picture, source, tone } = config;
    const lists = [
      [t("Braucht", "Needs"), config.needs],
      [t("Was im Weg steht", "What gets in the way"), config.hurdles],
      [t("So erreicht man sie", "Where to reach them"), config.reach],
    ] as [string, string[]][];
    return (
      <Canvas tone="white" padding={0}>
        <Row style={{ height: 392 }}>
          <Area tone={tone} style={{ width: 350, padding: 36, justifyContent: "space-between" }}>
            <Caption size={9}>{t("Zielgruppe im Porträt", "Portrait of a target group")}</Caption>
            <Box>
              <Headline size={Math.min(92, Math.round(460 / Math.max(1, name.length)))}>
                {name}
              </Headline>
              <Kicker style={{ fontSize: 10.5, marginTop: 10 }}>{about}</Kicker>
              <Lead size={17}>{config.lead}</Lead>
            </Box>
          </Area>
          <Area tone={tone} style={{ width: mm(210) - 350 }}>
            <Photo src={picture} seed={name + about} columns={5} rows={8} style={{ height: 392 }} />
          </Area>
        </Row>
        <Box style={{ flex: 1, padding: 36, paddingTop: 26, paddingBottom: 26 }}>
          <Row style={{ gap: 28 }}>
            <Box style={{ flex: 1 }}>
              <Body size={config.text.length > 240 ? 11 : 13}>{config.text}</Body>
            </Box>
            <Box style={{ flex: 1.15, gap: 12 }}>
              {quotes.map((quote, index) => (
                <Quote key={String(index)}>{quote}</Quote>
              ))}
            </Box>
          </Row>
          <Box style={{ flex: 1 }} />
          <Row style={{ gap: 20 }}>
            {lists.map(
              ([label, items]) =>
                items.some(Boolean) && (
                  <Box key={label} style={{ flex: 1 }}>
                    <Rule thick style={{ marginBottom: 9 }} />
                    <Headline size={15} style={{ marginBottom: 9 }}>
                      {label}
                    </Headline>
                    <Points items={items} size={10} gap={4} />
                  </Box>
                ),
            )}
          </Row>
          <Caption style={{ marginTop: 18 }}>{source}</Caption>
        </Box>
      </Canvas>
    );
  },
});

function Quote({ children }: { children: string }) {
  const { accent } = useTone();
  const { t } = useAsset();
  if (!children) return null;
  return (
    <Box style={{ borderLeftWidth: 3, borderColor: accent, paddingLeft: 12 }}>
      <Text style={{ fontFamily: DISPLAY, fontStyle: "italic", fontSize: 15, lineHeight: 1.28 }}>
        <Inline>{t(`„${children}“`, `“${children}”`)}</Inline>
      </Text>
    </Box>
  );
}
