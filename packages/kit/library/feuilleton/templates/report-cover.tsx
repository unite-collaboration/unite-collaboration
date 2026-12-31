import {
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
  day,
  defineTemplate,
  image,
  language,
  line,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 50 }),
  title: line({ en: "Title", de: "Titel" }, { max: 70 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 130 }),
  picture: image({ en: "Picture", de: "Bild" }),
  large: line({ en: "Large, such as the year", de: "Groß, etwa das Jahr" }, { max: 4 }),
  author: line({ en: "Written by", de: "Verfasst von" }, { max: 60 }),
  day: day({ en: "Day", de: "Tag" }),
  version: line({ en: "Version", de: "Version" }, { max: 12 }),
  back: text(
    { en: "On the back", de: "Auf der Rückseite" },
    { max: 600, hint: { en: "Without it, there is none", de: "Ohne Text gibt es keine" } },
  ),
});

export default defineTemplate({
  name: { en: "Report cover", de: "Berichtscover" },
  description: {
    en: "A front and a back in A4 for a report, a study or a project.",
    de: "Vorder- und Rückseite in A4 für einen Bericht, eine Studie oder ein Projekt.",
  },
  records: ["document", "project"],
  config,
  example: {
    language: "de",
    tone: "ink",
    kicker: "Befragung im Auftrag von Hafen & Söhne",
    title: "Was Menschen am Hafen suchen",
    lead: "24 Gespräche über Beratung, Öffnungszeiten und Samstage.",
    picture: "",
    large: "2026",
    author: "Aylin Berger, Jonas Falk",
    day: "2026-03-31",
    version: "1.0",
    back: "Wir haben in vier Wochen mit 24 Menschen gesprochen, die regelmäßig am Hafen einkaufen. Dieses Papier fasst zusammen, was wir gehört haben und was wir daraus machen.",
  },
  start: ({ record, language, today }) => {
    const sections = sectionsOf(record?.text ?? []);
    const first = sections.find(({ title }) => !title)?.paragraphs[0] ?? "";
    return {
      language,
      tone: "ink",
      kicker: shorten(record?.company?.name ?? "", 50),
      title: shorten(record?.title ?? "", 70),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      large: today.slice(0, 4),
      day: today,
      back: shorten(first, 600),
    };
  },
  component: ({ config }) => <Cover {...config} />,
});

function Cover({ tone, title, large, back, ...props }: z.output<typeof config>) {
  const { t, day, own } = useAsset();
  const facts = [
    [t("Verfasst von", "Written by"), props.author],
    [t("Stand", "As of"), props.day && day(props.day, "long")],
    ["Version", props.version],
  ].filter(([, words]) => words);
  const side = { height: 841, paddingHorizontal: 48, paddingVertical: 42 };
  return (
    <>
      <Canvas tone={tone} padding={0}>
        <Photo
          src={props.picture}
          seed={title}
          columns={4}
          rows={5}
          style={{ position: "absolute", top: 0, right: 0, width: 200, height: 250 }}
        />
        <Box style={side}>
          <Brand size={14} height={28} />
          <Box style={{ height: large ? 215 : 290 }} />
          {large !== "" && (
            <Headline size={large.length > 3 ? 178 : 220} style={{ marginLeft: -6 }}>
              {large}
            </Headline>
          )}
          <Rule thick style={{ marginTop: 14, marginBottom: 20 }} />
          <Kicker style={{ fontSize: 12 }}>{props.kicker}</Kicker>
          <Headline size={sizeFor(title, 50, 34)}>{title}</Headline>
          <Lead size={16} style={{ maxWidth: 400 }}>
            {props.lead}
          </Lead>
          <Box style={{ flex: 1 }} />
          <Row style={{ gap: 24 }}>
            {facts.map(([label = "", words = ""], index) => (
              <Box key={label} style={{ flex: index ? 1 : 1.6 }}>
                <Caption size={8.5}>{label}</Caption>
                <Headline size={12}>{words}</Headline>
              </Box>
            ))}
          </Row>
        </Box>
      </Canvas>
      {back !== "" && (
        <Canvas tone={tone} padding={0}>
          <Box style={side}>
            <Box style={{ flex: 1 }} />
            <Body size={16} style={{ maxWidth: 380 }}>
              {back}
            </Body>
            <Rule thick style={{ marginTop: 34, marginBottom: 16 }} />
            <Row style={{ justifyContent: "space-between", gap: 24 }}>
              <Brand size={12} height={26} />
              <Caption size={9.5} style={{ textAlign: "right" }}>
                {[...own.address, own.email, own.website].filter(Boolean).join("\n")}
              </Caption>
            </Row>
          </Box>
        </Canvas>
      )}
    </>
  );
}
