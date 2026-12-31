import {
  Area,
  Bars,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  LABEL,
  Numbers,
  sizeFor,
  useTone,
} from "@unite/design";
import {
  type Block,
  Box,
  defineTemplate,
  group,
  line,
  list,
  number,
  Ring,
  Row,
  sectionsOf,
  shorten,
  type TableContent,
  Text,
  useAsset,
  wordsOf,
  z,
} from "@unite/kit";

const value = (max: number) => line({ en: "Number", de: "Zahl" }, { max });
const label = (max: number) => line({ en: "What it says", de: "Was sie sagt" }, { max });
const bar = group(
  { en: "Bar", de: "Balken" },
  {
    label: line({ en: "Name", de: "Name" }, { max: 24 }),
    value: number({ en: "Value", de: "Wert" }, { min: 0 }),
  },
);
const figure = group({ en: "Number", de: "Zahl" }, { value: value(8), label: label(50) });
const config = z.strictObject({
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 50 }),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  main: group({ en: "Largest number", de: "Größte Zahl" }, { value: value(6), label: label(90) }),
  share: group(
    { en: "Ring", de: "Ring" },
    {
      percent: number(
        { en: "Filled, in percent", de: "Gefüllt, in Prozent" },
        { min: 0, max: 100 },
      ),
      label: label(70),
    },
  ),
  chart: group(
    { en: "Chart", de: "Diagramm" },
    {
      title: line({ en: "Title", de: "Titel" }, { max: 40 }),
      unit: line({ en: "Unit", de: "Einheit" }, { max: 4 }),
      bars: list({ en: "Bars", de: "Balken" }, bar, { max: 6 }),
    },
  ),
  numbers: list({ en: "Small numbers", de: "Kleine Zahlen" }, figure, { max: 3 }),
  source: line({ en: "Source", de: "Quelle" }, { max: 90 }),
});

export default defineTemplate({
  name: { en: "Numbers poster", de: "Zahlenplakat" },
  description: {
    en: "An infographic in A3: one huge number, and a few more that explain it.",
    de: "Eine Infografik in A3: eine riesige Zahl und ein paar weitere, die sie erklären.",
  },
  records: ["document", "goal"],
  config,
  example: {
    kicker: "Befragung am Hafen 2026",
    title: "Wer beraten wird, kommt wieder",
    main: { value: "3×", label: "so oft kommen Menschen zurück, die einmal beraten wurden" },
    share: { percent: 71, label: "kommen direkt in den Laden, ohne vorher anzurufen" },
    chart: {
      title: "Woher die Leute kommen",
      unit: "%",
      bars: [
        { label: "Laden", value: 71 },
        { label: "Website", value: 20 },
        { label: "Telefon", value: 9 },
      ],
    },
    numbers: [
      { value: "24", label: "Gespräche in vier Wochen" },
      { value: "340", label: "Besuche an einem Samstag" },
      { value: "20", label: "Minuten dauert eine Beratung" },
    ],
    source: "Eigene Befragung mit 24 Interviews, März 2026",
  },
  start: ({ record, language }) => {
    // For a goal, it is said where it stands and how that is measured. The numbers have to come from people.
    const { summary, measuredBy } = record?.fields ?? {};
    return {
      kicker: shorten(String(summary ?? ""), 50),
      title: shorten(record?.title ?? "", 60),
      main: { value: "", label: "" },
      share: { percent: 0, label: "" },
      chart: chartFrom(record?.text ?? [], language),
      source: shorten(String(measuredBy ?? ""), 90),
    };
  },
  component: ({ config }) => <Poster {...config} />,
});

/** The first table with a name in front and a number at the end of each line. */
function chartFrom(blocks: Block[], language: "de" | "en") {
  const isTable = ({ type }: Block) => type === "table";
  const section = sectionsOf(blocks).find(({ blocks }) => blocks.some(isTable));
  const table = section?.blocks.find(isTable)?.content as TableContent | undefined;
  const rows = (table?.rows ?? [])
    .slice(table?.headerRows ?? 0)
    .map(({ cells }) =>
      cells.map((cell) => wordsOf({ content: Array.isArray(cell) ? cell : cell.content })),
    );
  const bars = rows.map((cells) => {
    const digits = (cells.at(-1) ?? "").replace(/[^\d.,]/g, "");
    const plain =
      language === "de" ? digits.replace(/\./g, "").replace(",", ".") : digits.replace(/,/g, "");
    return { label: shorten(cells[0] ?? "", 24), value: plain ? Number(plain) : Number.NaN };
  });
  const isFine = rows.every((cells) => cells.length > 1) && bars.every(({ value }) => value >= 0);
  const isShare = rows.length > 0 && rows.every((cells) => cells.at(-1)?.includes("%"));
  return {
    title: shorten(section?.title ?? "", 40),
    unit: isShare ? "%" : "",
    bars: isFine ? bars.slice(0, 6) : [],
  };
}

function Poster({ main, share, chart, numbers, ...props }: z.output<typeof config>) {
  return (
    <Canvas size="A3" padding={0}>
      <Box style={{ height: 1190 }}>
        <Box style={{ paddingHorizontal: 56, paddingTop: 44, paddingBottom: 28 }}>
          <Kicker style={{ fontSize: 17, marginBottom: 8 }}>{props.kicker}</Kicker>
          <Headline size={sizeFor(props.title, 66, 32)}>{props.title}</Headline>
        </Box>
        {main.value !== "" && (
          <Area tone="red" style={{ paddingHorizontal: 56, paddingTop: 10, paddingBottom: 34 }}>
            <Headline size={main.value.length > 4 ? 180 : main.value.length > 3 ? 225 : 270}>
              {main.value}
            </Headline>
            <Headline size={25} light style={{ maxWidth: 560 }}>
              {main.label}
            </Headline>
          </Area>
        )}
        <Row style={{ flex: 1 }}>
          {share.percent > 0 && (
            <Area tone="ochre" style={{ width: 330, padding: 40, justifyContent: "center" }}>
              <Share {...share} />
            </Area>
          )}
          {chart.bars.length > 0 && (
            <Area tone="blue" style={{ flex: 1, padding: 34, justifyContent: "center" }}>
              <Headline size={25} style={{ marginBottom: 18 }}>
                {chart.title}
              </Headline>
              <Bars items={chart.bars} unit={chart.unit} size={share.percent ? 15 : 24} />
            </Area>
          )}
        </Row>
        <Box style={{ paddingHorizontal: 56, paddingTop: 34, paddingBottom: 34 }}>
          <Numbers width={730} items={numbers} size={62} />
          <Row style={{ marginTop: 24, gap: 24, alignItems: "flex-end" }}>
            <Caption size={12} style={{ flex: 1 }}>
              {props.source}
            </Caption>
            <Brand size={14} height={30} />
          </Row>
        </Box>
      </Box>
    </Canvas>
  );
}

function Share({ percent, label: words }: { percent: number; label: string }) {
  const { percent: write } = useAsset();
  const { accent, soft } = useTone();
  return (
    <>
      <Box style={{ width: 200, height: 200, justifyContent: "center" }}>
        <Box style={{ position: "absolute", top: 0, left: 0 }}>
          <Ring
            values={[percent]}
            total={100}
            colors={[accent]}
            track={soft}
            size={200}
            width={15}
          />
        </Box>
        <Headline size={40} style={{ textAlign: "center" }}>
          {write(percent)}
        </Headline>
      </Box>
      <Text style={{ fontFamily: LABEL, fontSize: 16, lineHeight: 1.3, marginTop: 16 }}>
        {words}
      </Text>
    </>
  );
}
