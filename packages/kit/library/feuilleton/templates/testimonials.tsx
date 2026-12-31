import {
  Area,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  Pattern,
  Portrait,
  sizeFor,
  type Tone,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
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

export default defineTemplate({
  name: { en: "Testimonials", de: "Kundenstimmen" },
  description: {
    en: "What people say about you, as a page of colourful quotes: one large and up to four small ones.",
    de: "Was Menschen über euch sagen, als Seite voller Farben: ein großes Zitat und bis zu vier kleine.",
  },
  records: ["feedback", "company"],
  config: z.strictObject({
    language: language(),
    title: line({ en: "Title", de: "Titel" }, { max: 50 }),
    voices: list(
      { en: "Voices", de: "Stimmen" },
      group(
        { en: "Voice", de: "Stimme" },
        {
          words: text({ en: "Words", de: "Worte" }, { max: 150 }),
          name: line({ en: "Name", de: "Name" }, { max: 40 }),
          role: line({ en: "Who that is", de: "Wer das ist" }, { max: 50 }),
          picture: image({ en: "Face", de: "Gesicht" }),
        },
      ),
      { max: 5, hint: { en: "The first one is large", de: "Die erste ist groß" } },
    ),
  }),
  example: {
    language: "de",
    title: "Was man über uns sagt",
    voices: [
      {
        words: "Sie haben erst gar nichts gezeichnet. Sie haben sich hingesetzt und zugehört.",
        name: "Mira Sommer",
        role: "Leitung Marketing, Hafen & Söhne",
        picture: "",
      },
      {
        words: "Wir dachten, es sind die Preise. Nach zwei Tagen wussten wir es besser.",
        name: "Jonas Falk",
        role: "Produktmanagement, Hafen & Söhne",
        picture: "",
      },
      {
        words: "Seit die Tafel hängt, läutet das Telefon nur noch halb so oft.",
        name: "Team am Tresen",
        role: "Hafen & Söhne",
        picture: "",
      },
      {
        words: "Endlich Schilder, die nicht mit mir schimpfen.",
        name: "Leserin, 71",
        role: "Lesesaal Lindengasse",
        picture: "",
      },
      {
        words: "Die Karte steckt seit zwei Jahren in meiner Jacke.",
        name: "Wanderer, 46",
        role: "Nordufer",
        picture: "",
      },
    ],
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const said = [
      String(record?.fields.statement ?? ""),
      ...sections.flatMap(({ quotes }) => quotes),
    ]
      .filter(Boolean)
      .slice(0, 5);
    return {
      language,
      title: language === "de" ? "Was man über uns sagt" : "What people say about us",
      voices: said.map((words) => ({
        words: shorten(words, 150),
        name: shorten(record?.contact?.name ?? "", 40),
        role: shorten(record?.company?.name ?? "", 50),
        picture: "",
      })),
    };
  },
  component: ({ config }) => {
    const { t, own } = useAsset();
    const { title, voices } = config;
    const [first, ...others] = voices.filter(({ words }) => words);
    const rows: (typeof others)[] = [];
    for (let at = 0; at < others.length; at += 2) rows.push(others.slice(at, at + 2));
    return (
      <Canvas tone="paper" padding={0}>
        <Row
          style={{
            justifyContent: "space-between",
            alignItems: "center",
            padding: 36,
            paddingBottom: 24,
          }}
        >
          <Box style={{ flex: 1 }}>
            <Kicker>{t("Stimmen", "Voices")}</Kicker>
            <Headline size={sizeFor(title, 36, 16)}>{title}</Headline>
          </Box>
          <Brand size={11} />
        </Row>
        {first && <Voice {...first} tone="red" isLarge />}
        {rows.map((row, index) => (
          <Row key={String(index)} style={{ flex: 1 }}>
            {row.map((voice, at) => (
              <Voice key={String(at)} {...voice} tone={tones[index * 2 + at] ?? "white"} />
            ))}
            {row.length === 1 && (
              <Area tone={tones[index * 2 + 1] ?? "white"} style={{ flex: 1 }}>
                <Pattern seed={title + own.name} columns={6} rows={4} style={{ flex: 1 }} />
              </Area>
            )}
          </Row>
        ))}
        {!rows.length && (
          <Pattern seed={title} columns={7} rows={5} style={{ width: mm(210), flex: 1 }} />
        )}
      </Canvas>
    );
  },
});

const tones: Tone[] = ["ochre", "blue", "ink", "green"];

function Voice({
  words,
  name,
  role,
  picture,
  tone,
  isLarge = false,
}: {
  words: string;
  name: string;
  role: string;
  picture: string;
  tone: Tone;
  isLarge?: boolean;
}) {
  const size = isLarge ? (words.length > 110 ? 28 : 36) : words.length > 100 ? 15 : 20;
  return (
    <Area
      tone={tone}
      style={{
        padding: isLarge ? 36 : 26,
        justifyContent: "space-between",
        gap: 14,
        ...(isLarge ? { minHeight: 230 } : { flex: 1 }),
      }}
    >
      <Words size={size}>{words}</Words>
      <Row style={{ gap: 11, alignItems: "center" }}>
        {(isLarge || picture) && name && (
          <Portrait src={picture} name={name} size={isLarge ? 50 : 34} />
        )}
        <Box style={{ flex: 1 }}>
          <Headline size={isLarge ? 15 : 12.5}>{name}</Headline>
          <Caption size={isLarge ? 9.5 : 8.5}>{role}</Caption>
        </Box>
      </Row>
    </Area>
  );
}

function Words({ children, size }: { children: string; size: number }) {
  const { language } = useAsset();
  const { ink } = useTone();
  const [open, close] = language === "de" ? ["„", "“"] : ["“", "”"];
  return (
    <Text
      style={{
        fontFamily: DISPLAY,
        fontStyle: "italic",
        fontSize: size,
        lineHeight: 1.22,
        color: ink,
      }}
    >
      <Inline>{`${open}${children}${close}`}</Inline>
    </Text>
  );
}
