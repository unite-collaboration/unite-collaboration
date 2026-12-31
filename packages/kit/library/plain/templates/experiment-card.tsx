import { Blank, GREY, INK, LINE, Points, Sheet, Status, useColors } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  Inline,
  language,
  line,
  list,
  Row,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const words = (en: string, de: string, max = 130) => text({ en, de }, { max });
const config = z.strictObject({
  language: language(),
  belief: words("We believe that", "Wir glauben, dass"),
  effect: words("Because of that", "Dadurch"),
  test: words("What we try", "Was wir ausprobieren", 280),
  measure: words("What we measure", "Was wir messen", 120),
  threshold: line({ en: "It is confirmed if", de: "Bestätigt, wenn" }, { max: 120 }),
  from: day({ en: "From", de: "Von" }),
  until: day({ en: "Until", de: "Bis" }),
  who: line({ en: "Who", de: "Wer" }, { max: 35 }),
  effort: line({ en: "Effort", de: "Aufwand" }, { max: 35 }),
  outcome: choice(
    { en: "Result", de: "Ergebnis" },
    {
      open: { en: "Not known yet", de: "Noch offen" },
      confirmed: { en: "Confirmed", de: "Bestätigt" },
      refuted: { en: "Refuted", de: "Widerlegt" },
      unclear: { en: "Unclear", de: "Unklar" },
    },
  ),
  learned: words("What we have learned", "Was wir gelernt haben", 320),
  next: list(
    { en: "What we do now", de: "Was wir jetzt tun" },
    line({ en: "Entry", de: "Punkt" }, { max: 85 }),
    { max: 3 },
  ),
});

export default defineTemplate({
  name: { en: "Experiment card", de: "Experimentkarte" },
  description: {
    en: "One assumption, how it is put to the test, and from when on it counts as confirmed. The result comes later.",
    de: "Eine Annahme, wie sie überprüft wird und ab wann sie als bestätigt gilt. Das Ergebnis kommt später dazu.",
  },
  records: ["idea"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    belief: "mehr Menschen eine Beratung nutzen, wenn wir samstags bis 18 Uhr offen haben",
    effect: "kommen auch die wieder, die unter der Woche arbeiten.",
    test: "An vier Samstagen öffnen wir bis 18 Uhr, mit einer Person mehr am Beratungstisch. Angekündigt wird es nur auf dem Aufsteller vor der Tür.",
    measure: "Beratungen zwischen 13 und 18 Uhr, gezählt mit einer Strichliste am Tisch",
    threshold: "Mindestens 12 Beratungen pro Samstag",
    from: "2026-05-09",
    until: "2026-05-30",
    who: "Jonas Falk",
    effort: "20 Stunden, etwa 600 €",
    outcome: "confirmed",
    learned:
      "Im Schnitt waren es 15 Beratungen, die meisten nach 15 Uhr. Zwei von drei Menschen waren **zum ersten Mal** hier.",
    next: [
      "Samstags bis 18 Uhr offen lassen, ab Juni",
      "Im September dasselbe am Bahnhof ausprobieren",
    ],
  },
  start: ({ language, record }) => ({
    language,
    belief: shorten(String(record?.fields.product ?? ""), 130),
    effect: shorten(String(record?.fields.need ?? ""), 130),
    outcome: "open",
  }),
  component: ({ config }) => <Experiment {...config} />,
});

function Step({ number, title, value }: { number: number; title: string; value: string }) {
  const { color, on } = useColors();
  return (
    <Row style={{ gap: 14, paddingVertical: 9, borderTopWidth: 0.6, borderColor: LINE }}>
      <Box
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 8.5, lineHeight: 1.2, fontWeight: 700, color: on }}>{number}</Text>
      </Box>
      <Text style={{ width: 104, fontWeight: 600, paddingTop: 2 }}>{title}</Text>
      <Text style={{ flex: 1, paddingTop: 2, minHeight: 28 }}>
        <Inline>{value}</Inline>
      </Text>
    </Row>
  );
}

function Experiment(props: z.output<typeof config>) {
  const {
    belief,
    effect,
    test,
    measure,
    threshold,
    from,
    until,
    who,
    effort,
    outcome,
    learned,
    next,
  } = props;
  const { record, t, day } = useAsset();
  const { pale, accent } = useColors();
  if (!record) return null;
  const outcomes = {
    open: ["idle", t("Noch offen", "Not known yet")],
    confirmed: ["good", t("Bestätigt", "Confirmed")],
    refuted: ["bad", t("Widerlegt", "Refuted")],
    unclear: ["waiting", t("Unklar", "Unclear")],
  } as const;
  const lines = [
    [t("Wir glauben, dass", "We believe that"), belief],
    [t("Dadurch", "Because of that"), effect],
  ].filter(([, value]) => value);
  const label = { fontSize: 8, lineHeight: 1.4, fontWeight: 600, color: accent };
  return (
    <Sheet
      single
      kicker={t("Experiment", "Experiment")}
      title={record.title}
      facts={[
        [
          t("Zeitraum", "Period"),
          [from, until]
            .filter(Boolean)
            .map((each) => day(each))
            .join(" – "),
        ],
        [t("Wer", "Who"), who],
        [t("Aufwand", "Effort"), effort],
      ]}
    >
      {lines.length > 0 && (
        <Box
          style={{ backgroundColor: pale, borderRadius: 8, padding: 16, marginBottom: 14, gap: 8 }}
        >
          {lines.map(([title, value]) => (
            <Box key={title}>
              <Text style={label}>{title}</Text>
              <Text style={{ fontSize: 11.5, lineHeight: 1.45, fontWeight: 500 }}>
                <Inline>{value ?? ""}</Inline>
              </Text>
            </Box>
          ))}
        </Box>
      )}
      <Step number={1} title={t("Was wir ausprobieren", "What we try")} value={test} />
      <Step number={2} title={t("Was wir messen", "What we measure")} value={measure} />
      <Step
        number={3}
        title={t("Bestätigt, wenn", "Confirmed if")}
        value={threshold && `**${threshold}**`}
      />
      <Box
        style={{ borderWidth: 0.9, borderColor: INK, borderRadius: 8, padding: 16, marginTop: 14 }}
      >
        <Row style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 7 }}>
          <Text style={{ fontSize: 14, lineHeight: 1.3, fontWeight: 600 }}>
            {t("Was herausgekommen ist", "What came out")}
          </Text>
          <Status tone={outcomes[outcome][0]}>{outcomes[outcome][1]}</Status>
        </Row>
        {learned ? (
          <Text style={{ marginBottom: 8 }}>
            <Inline>{learned}</Inline>
          </Text>
        ) : (
          <Blank label={t("Was wir gelernt haben", "What we have learned")} lines={3} />
        )}
        {next.some(Boolean) ? (
          <Box>
            <Text style={{ fontWeight: 600, color: GREY, marginBottom: 4 }}>
              {t("Was wir jetzt tun", "What we do now")}
            </Text>
            <Points kind="number" items={next} />
          </Box>
        ) : (
          <Blank label={t("Was wir jetzt tun", "What we do now")} lines={2} />
        )}
      </Box>
    </Sheet>
  );
}
