import { GREY, Sheet, useColors } from "@unite/design";
import {
  Box,
  defineTemplate,
  Inline,
  language,
  line,
  list,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const field = (en: string, de: string, hintEn: string, hintDe: string) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 85 }), {
    max: 4,
    hint: { en: hintEn, de: hintDe },
  });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  strengths: field("Strengths", "Stärken", "What we are good at", "Was wir gut können"),
  weaknesses: field("Weaknesses", "Schwächen", "What we lack", "Was uns fehlt"),
  opportunities: field(
    "Opportunities",
    "Chancen",
    "What helps from outside",
    "Was von außen hilft",
  ),
  threats: field("Threats", "Risiken", "What endangers us from outside", "Was von außen gefährdet"),
  conclusion: text({ en: "What follows from it", de: "Was daraus folgt" }, { max: 220 }),
});

export default defineTemplate({
  name: { en: "SWOT", de: "SWOT-Analyse" },
  description: {
    en: "Strengths, weaknesses, opportunities and threats on one page across, with what follows from them.",
    de: "Stärken, Schwächen, Chancen und Risiken auf einer Seite im Querformat, und was daraus folgt.",
  },
  records: ["company", "project", "document"],
  config,
  example: {
    language: "de",
    title: "Hafen & Söhne vor dem zweiten Standort",
    strengths: [
      "Beratung, für die Menschen wiederkommen",
      "Ein Team, das seit Jahren zusammenarbeitet",
      "Großzügige Rückgabe",
    ],
    weaknesses: [
      "Drei verschiedene Angaben zu den Öffnungszeiten",
      "Termine nur am Telefon",
      "Wissen steckt in wenigen Köpfen",
    ],
    opportunities: [
      "Neue Wohnungen am Bahnhof, 400 Haushalte",
      "Kaiblick schließt samstags schon um 13 Uhr",
      "Menschen suchen wieder Beratung vor Ort",
    ],
    threats: [
      "Mieten am Hafen steigen",
      "Speicher Süd wirbt um dieselben Leute",
      "Baustelle vor der Tür bis Herbst",
    ],
    conclusion:
      "Erst die **Öffnungszeiten** in Ordnung bringen, dann am Bahnhof mit dem werben, was wir am besten können: beraten.",
  },
  start: ({ language, record }) => ({ language, title: (record?.title ?? "").slice(0, 60) }),
  component: ({ config }) => <Swot {...config} />,
});

const areas = {
  strengths: { letter: "S", ink: "#1b6e3c", soft: "#e9f5ed" },
  weaknesses: { letter: "W", ink: "#8a5300", soft: "#fdf3e1" },
  opportunities: { letter: "O", ink: "#2350b8", soft: "#ebf0fb" },
  threats: { letter: "T", ink: "#b3261e", soft: "#fcecea" },
};

function Swot(props: z.output<typeof config>) {
  const { title, conclusion } = props;
  const { t } = useAsset();
  const { accent } = useColors();
  const names = {
    strengths: t("Stärken", "Strengths"),
    weaknesses: t("Schwächen", "Weaknesses"),
    opportunities: t("Chancen", "Opportunities"),
    threats: t("Risiken", "Threats"),
  };
  const rows = [
    { side: t("Von innen", "From inside"), pair: ["strengths", "weaknesses"] },
    { side: t("Von außen", "From outside"), pair: ["opportunities", "threats"] },
  ] as const;
  return (
    <Sheet orientation="landscape" single kicker={t("SWOT-Analyse", "SWOT")} title={title}>
      <Row style={{ gap: 8, marginBottom: 5 }}>
        <Box style={{ width: 62 }} />
        {[t("Hilft uns", "Helps us"), t("Hindert uns", "Holds us back")].map((side) => (
          <Text key={side} style={{ flex: 1, fontSize: 8, lineHeight: 1.4, color: GREY }}>
            {side}
          </Text>
        ))}
      </Row>
      {rows.map(({ side, pair }) => (
        <Row key={side} style={{ gap: 8, marginBottom: 8 }}>
          <Text style={{ width: 62, fontSize: 8, lineHeight: 1.4, color: GREY }}>{side}</Text>
          {pair.map((key) => {
            const { letter, ink, soft } = areas[key];
            return (
              <Row
                key={key}
                style={{
                  flex: 1,
                  gap: 12,
                  minHeight: 128,
                  borderRadius: 6,
                  backgroundColor: soft,
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                }}
              >
                <Text
                  style={{ width: 36, fontSize: 30, lineHeight: 1.05, fontWeight: 700, color: ink }}
                >
                  {letter}
                </Text>
                <Box style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 11.5,
                      lineHeight: 1.35,
                      fontWeight: 600,
                      color: ink,
                      marginTop: 4,
                      marginBottom: 5,
                    }}
                  >
                    {names[key]}
                  </Text>
                  {props[key].filter(Boolean).map((words, index) => (
                    <Row key={String(index)} style={{ gap: 7, marginBottom: 2.5 }}>
                      <Box
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: ink,
                          marginTop: 4.5,
                        }}
                      />
                      <Text style={{ flex: 1, fontSize: 9, lineHeight: 1.35 }}>
                        <Inline>{words}</Inline>
                      </Text>
                    </Row>
                  ))}
                </Box>
              </Row>
            );
          })}
        </Row>
      ))}
      {conclusion && (
        <Row style={{ gap: 8, marginTop: 4 }}>
          <Text style={{ width: 62, fontWeight: 600, color: accent }}>{t("Also", "So")}</Text>
          <Text style={{ flex: 1 }}>
            <Inline>{conclusion}</Inline>
          </Text>
        </Row>
      )}
    </Sheet>
  );
}
