import {
  Area,
  Brand,
  Canvas,
  Caption,
  Headline,
  Pattern,
  Portrait,
  PullQuote,
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  image,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const quote = group(
  { en: "Quote", de: "Zitat" },
  {
    words: text({ en: "Words", de: "Worte" }, { max: 160 }),
    name: line({ en: "Who", de: "Wer" }, { max: 40 }),
    picture: image({ en: "Face", de: "Gesicht" }),
    look: choice(
      { en: "Look", de: "Aussehen" },
      {
        loud: { en: "Loud", de: "Laut" },
        quiet: { en: "Quiet", de: "Leise" },
        shapes: { en: "With shapes", de: "Mit Formen" },
      },
    ),
    tone: toneField(),
  },
);
type Quote = z.output<typeof quote>;
const looks = [
  { look: "loud", tone: "red" },
  { look: "quiet", tone: "paper" },
  { look: "shapes", tone: "green" },
  { look: "loud", tone: "ochre" },
] as const;

export default defineTemplate({
  name: { en: "Quote cards", de: "Zitatkarten" },
  description: {
    en: "Square pictures for social media with what people said, one quote on each.",
    de: "Quadratische Bilder für Social Media mit dem, was Menschen gesagt haben, ein Zitat pro Karte.",
  },
  records: ["feedback", "document"],
  config: z.strictObject({
    quotes: list({ en: "Quotes", de: "Zitate" }, quote, { min: 1, max: 30 }),
  }),
  example: {
    quotes: [
      {
        words: "Ich komme, weil man mich hier kennt.",
        name: "Kundin, 58",
        picture: "",
        ...looks[0],
      },
      {
        words: "Ich wollte nur kurz fragen. Das war vor zwei Stunden.",
        name: "Kunde am Fenstertisch",
        picture: "",
        ...looks[1],
      },
      {
        words: "Hier sagt mir jemand, was ich nicht brauche.",
        name: "Theo, Tischler",
        picture: "",
        ...looks[2],
      },
      { words: "Samstags länger, bitte!", name: "Elif, 34", picture: "", ...looks[3] },
    ],
  },
  start: ({ record }) => {
    const sections = sectionsOf(record?.text ?? []);
    const said = sections.flatMap(({ quotes }) => quotes);
    // Feedback is what somebody said, even if it is not marked as a quote.
    const words = said.length || record?.type !== "feedback" ? said : [record.title];
    return {
      quotes: (words.length ? words : [""]).slice(0, 30).map((each, index) => ({
        words: shorten(each, 160),
        name: "",
        picture: "",
        ...(looks[index % looks.length] ?? looks[0]),
      })),
    };
  },
  component: ({ config }) =>
    config.quotes.map((each, index) => (
      <Canvas key={String(index)} size={{ width: 120, height: 120 }} tone={each.tone} padding={0}>
        {each.look === "loud" ? (
          <Loud {...each} />
        ) : each.look === "quiet" ? (
          <Quiet {...each} />
        ) : (
          <Shapes {...each} />
        )}
      </Canvas>
    )),
});

const Who = ({ name, picture }: Quote) => (
  <Row style={{ alignItems: "center", gap: 10 }}>
    {picture !== "" && <Portrait src={picture} name={name} size={34} />}
    <Caption size={11} style={{ flex: 1 }}>
      {name}
    </Caption>
    <Brand size={8.5} height={16} />
  </Row>
);
function Loud(quote: Quote) {
  const { t } = useAsset();
  return (
    <Box style={{ height: 340, padding: 28 }}>
      <Headline size={sizeFor(quote.words, 46, 32)}>
        {t(`„${quote.words}“`, `“${quote.words}”`)}
      </Headline>
      <Box style={{ flex: 1 }} />
      <Rule thick style={{ marginBottom: 12 }} />
      <Who {...quote} />
    </Box>
  );
}
const Quiet = (quote: Quote) => (
  <Box style={{ height: 340, padding: 28 }}>
    <Box style={{ flex: 1, justifyContent: "center" }}>
      <PullQuote words={quote.words} size={sizeFor(quote.words, 32, 56)} />
    </Box>
    <Who {...quote} />
  </Box>
);
const Shapes = (quote: Quote) => (
  <Row style={{ height: 340 }}>
    <Pattern seed={quote.words} columns={2} rows={8} style={{ width: 85, height: 340 }} />
    <Area tone={quote.tone} style={{ width: 255, padding: 24 }}>
      <Headline size={sizeFor(quote.words, 32, 40)}>{quote.words}</Headline>
      <Box style={{ flex: 1 }} />
      <Who {...quote} />
    </Area>
  </Row>
);
