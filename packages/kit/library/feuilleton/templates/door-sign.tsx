import {
  Area,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  LABEL,
  Lead,
  sizeFor,
  type Tone,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  line,
  list,
  Path,
  QrCode,
  Row,
  Svg,
  Text,
  text,
  z,
} from "@unite/kit";

const turns = { right: 0, down: 90, left: 180, up: 270 };
const entry = group(
  { en: "Line", de: "Zeile" },
  {
    when: line({ en: "In front", de: "Davor" }, { max: 10 }),
    what: line({ en: "Words", de: "Worte" }, { max: 32 }),
  },
);

export default defineTemplate({
  name: { en: "Door sign", de: "Türschild" },
  description: {
    en: "A sign in A5 for a room, an exhibition or the way there, with an arrow, times and a code.",
    de: "Ein Schild in A5 für einen Raum, eine Ausstellung oder den Weg dorthin, mit Pfeil, Zeiten und Code.",
  },
  records: [],
  config: z.strictObject({
    tone: toneField(),
    arrow: choice(
      { en: "Arrow", de: "Pfeil" },
      {
        none: { en: "None", de: "Keiner" },
        left: { en: "To the left", de: "Nach links" },
        right: { en: "To the right", de: "Nach rechts" },
        up: { en: "Straight on", de: "Geradeaus" },
        down: { en: "Down", de: "Nach unten" },
      },
    ),
    number: line({ en: "Room number", de: "Raumnummer" }, { max: 5 }),
    title: line({ en: "Title", de: "Titel" }, { max: 32 }),
    lead: text({ en: "Below it", de: "Darunter" }, { max: 55 }),
    entries: list({ en: "Lines", de: "Zeilen" }, entry, { max: 4 }),
    link: line({ en: "Link, as a code to scan", de: "Link, als Code zum Scannen" }, { max: 200 }),
    linkText: line({ en: "Next to the code", de: "Neben dem Code" }, { max: 60 }),
  }),
  example: {
    tone: "ochre",
    arrow: "right",
    number: "1.04",
    title: "Werkstatt",
    lead: "Kommt herein, auch wenn die Tür zu ist.",
    entries: [
      { when: "10 Uhr", what: "Gut zuhören, Teil 1" },
      { when: "13 Uhr", what: "Zeichnen statt reden" },
      { when: "ab 16 Uhr", what: "Offen für alle" },
    ],
    link: "https://nordlicht.example/werkstatt",
    linkText: "Programm und Anmeldung",
  },
  start: ({ language }) => ({
    tone: "ochre",
    arrow: "none",
    title: language === "de" ? "Willkommen" : "Welcome",
  }),
  component: ({ config: { tone, arrow, number, title, lead, entries, link, linkText } }) => {
    const hasSide = arrow !== "none" || number !== "";
    // Next to a dark page, a dark side would not be seen.
    const side: Tone = tone === "ink" ? "ochre" : "ink";
    return (
      <Canvas size="A5" orientation="landscape" tone={tone} padding={0}>
        <Row style={{ height: 419 }}>
          {hasSide && (
            <Area tone={side} style={{ width: 176, padding: 24 }}>
              <Headline size={number.length > 4 ? 36 : 54}>{number}</Headline>
              <Box style={{ flex: 1 }} />
              {arrow !== "none" && <Arrow turn={turns[arrow]} />}
            </Area>
          )}
          <Box style={{ flex: 1, paddingHorizontal: 32, paddingVertical: 28 }}>
            <Headline size={sizeFor(title, 60, 14)}>{title}</Headline>
            <Lead size={16}>{lead}</Lead>
            <Box style={{ flex: 1 }} />
            {entries.map((each, index) => (
              <Entry key={String(index)} {...each} />
            ))}
            <Row style={{ marginTop: 18, gap: 12, alignItems: "flex-end" }}>
              {link !== "" && (
                <Area tone="white" style={{ padding: 6 }}>
                  <QrCode value={link} size={56} />
                </Area>
              )}
              <Caption size={10} style={{ flex: 1 }}>
                {linkText}
              </Caption>
              <Brand size={9} height={20} />
            </Row>
          </Box>
        </Row>
      </Canvas>
    );
  },
});

function Entry({ when, what }: z.output<typeof entry>) {
  const { ink } = useTone();
  return (
    <Row style={{ gap: 14, paddingVertical: 4, borderTopWidth: 1, borderColor: ink }}>
      {when !== "" && (
        <Text
          style={{ width: 84, fontFamily: LABEL, fontWeight: 700, fontSize: 13, lineHeight: 1.4 }}
        >
          {when}
        </Text>
      )}
      <Text style={{ flex: 1, fontFamily: DISPLAY, fontSize: 15, lineHeight: 1.25 }}>{what}</Text>
    </Row>
  );
}
function Arrow({ turn }: { turn: number }) {
  const { accent } = useTone();
  return (
    <Svg viewBox="0 0 100 100" width={128} height={128}>
      <Path
        d="M4 42h58l-24 -24l12 -12l46 44l-46 44l-12 -12l24 -24h-58z"
        fill={accent}
        transform={`rotate(${turn} 50 50)`}
      />
    </Svg>
  );
}
