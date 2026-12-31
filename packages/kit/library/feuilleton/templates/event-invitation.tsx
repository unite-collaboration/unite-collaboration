import {
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Rule,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  Circle,
  day,
  defineTemplate,
  language,
  line,
  mix,
  QrCode,
  Row,
  Svg,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  greeting: line({ en: "Greeting", de: "Anrede" }, { max: 50 }),
  text: text({ en: "Text", de: "Text" }, { max: 480 }),
  day: day({ en: "Day", de: "Tag" }),
  time: line({ en: "Time", de: "Uhrzeit" }, { max: 40 }),
  place: line({ en: "Place", de: "Ort" }, { max: 60 }),
  extra: line({ en: "Good to know", de: "Gut zu wissen" }, { max: 90 }),
  answerBy: day({ en: "Answer by", de: "Antwort bis" }),
  answerTo: line({ en: "Answer to", de: "Antwort an" }, { max: 50 }),
  link: line({ en: "Link as a code", de: "Link als Code" }, { max: 200 }),
});

export default defineTemplate({
  name: { en: "Invitation", de: "Einladung" },
  description: {
    en: "An invitation in A5: the title in front, the words and all details on the back.",
    de: "Eine Einladung in A5: vorne der Titel, hinten die Worte und alles Wichtige.",
  },
  records: ["meeting"],
  config,
  example: {
    language: "de",
    tone: "green",
    kicker: "Einladung",
    title: "Ein Sommerabend am Hafen",
    greeting: "Liebe Mira,",
    text: "ein halbes Jahr lang haben wir zugehört, gezeichnet und wieder verworfen. Jetzt gibt es etwas zu sehen.\n\nWir decken einen langen Tisch, zeigen, was entstanden ist, und stoßen darauf an. Bring gern jemanden mit.",
    day: "2026-06-12",
    time: "ab 18 Uhr, Essen um 19 Uhr",
    place: "Halle 3, Uferstraße 48, Linz",
    extra: "Wir essen draußen. Nimm eine Jacke mit.",
    answerBy: "2026-05-29",
    answerTo: "aylin@nordlicht.example",
    link: "https://nordlicht.example/sommer",
  },
  start: ({ record, own, language }) => ({
    language,
    tone: "green",
    kicker: language === "de" ? "Einladung" : "Invitation",
    title: (record?.title ?? "").slice(0, 60),
    day: String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10),
    place: String(record?.fields.location ?? "").slice(0, 60),
    answerTo: own.email.slice(0, 50),
  }),
  component: ({ config }) => <Invitation {...config} />,
});

function Invitation({ title, tone, ...props }: z.output<typeof config>) {
  const { t, day } = useAsset();
  const by = props.answerBy && day(props.answerBy, "long");
  const facts = [
    [t("Wann", "When"), props.day && day(props.day, "full"), props.time],
    [t("Wo", "Where"), props.place],
    [t("Gut zu wissen", "Good to know"), props.extra],
    [t("Antwort", "Answer"), by && t(`bis ${by}`, `by ${by}`), props.answerTo],
  ].map(([label = "", ...lines]) => ({ label, words: lines.filter(Boolean).join("\n") }));
  return (
    <>
      <Canvas size="A5" tone={tone} padding={0}>
        <Sun />
        <Box style={{ padding: 36 }}>
          <Kicker style={{ fontSize: 13, marginBottom: 10 }}>{props.kicker}</Kicker>
          <Headline size={sizeFor(title, 46, 34)}>{title}</Headline>
        </Box>
      </Canvas>
      <Canvas size="A5" padding={0}>
        <Box style={{ height: 595, paddingHorizontal: 36, paddingTop: 34, paddingBottom: 32 }}>
          <Headline size="s">{props.greeting}</Headline>
          <Body size={props.text.length > 280 ? 12 : 14} style={{ marginTop: 10 }}>
            {props.text}
          </Body>
          <Box style={{ flex: 1 }} />
          <Rule thick style={{ marginBottom: 12 }} />
          <Row style={{ gap: 16, marginBottom: 20 }}>
            <Box style={{ flex: 1, gap: 7 }}>
              {facts
                .filter(({ words }) => words)
                .map(({ label, words }) => (
                  <Row key={label} style={{ gap: 10 }}>
                    <Caption size={8.5} style={{ width: 66, flexShrink: 0, marginTop: 1.5 }}>
                      {label}
                    </Caption>
                    <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 1.35 }}>{words}</Text>
                  </Row>
                ))}
            </Box>
            <QrCode value={props.link} size={62} />
          </Row>
          <Brand size={9} height={18} />
        </Box>
      </Canvas>
    </>
  );
}

/** Rings that rise from the lower edge. */
function Sun() {
  const { accent, ground, soft } = useTone();
  const rings = [
    soft,
    mix(accent, ground, 0.7),
    mix(accent, ground, 0.45),
    mix(accent, ground, 0.2),
    accent,
  ];
  return (
    <Svg
      viewBox="0 0 420 330"
      style={{ position: "absolute", left: 0, bottom: 0, width: 419.53, height: 330 }}
    >
      {rings.map((fill, index) => (
        <Circle key={fill} cx={210} cy={330} r={320 - index * 58} fill={fill} />
      ))}
    </Svg>
  );
}
