import { GREY, Sheet, Small, Status, Table, type Tone } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const level = (en: string, de: string) =>
  choice(
    { en, de },
    {
      low: { en: "Low", de: "Gering" },
      middle: { en: "Medium", de: "Mittel" },
      high: { en: "High", de: "Hoch" },
    },
  );
const risk = group(
  { en: "Risk", de: "Risiko" },
  {
    title: line({ en: "What could happen", de: "Was passieren könnte" }, { max: 120 }),
    result: text({ en: "What that would mean", de: "Was das hieße" }, { max: 200 }),
    chance: level("How likely", "Wie wahrscheinlich"),
    damage: level("How bad", "Wie schlimm"),
    measure: text({ en: "What we do about it", de: "Was wir dagegen tun" }, { max: 240 }),
    who: line({ en: "Who looks after it", de: "Wer sich kümmert" }, { max: 50 }),
    isOver: choice(
      { en: "Status", de: "Stand" },
      {
        open: { en: "Open", de: "Offen" },
        watched: { en: "Under control", de: "Im Griff" },
        over: { en: "Over", de: "Vorbei" },
      },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  asOf: day({ en: "As of", de: "Stand vom" }),
  risks: list({ en: "Risks", de: "Risiken" }, risk, { max: 30 }),
});

export default defineTemplate({
  name: { en: "Risk register", de: "Risikoliste" },
  description: {
    en: "All risks of a project, the most serious first, in a matrix and as a list with what is done about them.",
    de: "Alle Risiken eines Projekts, die ernstesten zuerst, als Matrix und als Liste mit Maßnahmen.",
  },
  records: ["project"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    asOf: "2026-05-04",
    risks: [
      {
        title: "Die Druckerei hat im Juni keinen Platz",
        result: "Die Tafel fehlt bei der Eröffnung.",
        chance: "middle",
        damage: "high",
        measure: "Platz bis 15. Mai fest buchen, zweite Druckerei anfragen.",
        who: "Jonas Falk",
        isOver: "open",
      },
      {
        title: "Freigaben bleiben im Urlaub liegen",
        result: "Eine Woche Verzug je Runde.",
        chance: "high",
        damage: "middle",
        measure: "Vertretung für Mira ab 1. Juni benennen.",
        who: "Mira Sommer",
        isOver: "open",
      },
      {
        title: "Texte für die Website fehlen",
        result: "Die Startseite geht mit Lücken online.",
        chance: "middle",
        damage: "middle",
        measure: "Erste Fassung aus den Gesprächen schreiben.",
        who: "Aylin Berger",
        isOver: "watched",
      },
      {
        title: "Das Denkmalamt lehnt die Tafel ab",
        result: "Ein neuer Entwurf wird nötig.",
        chance: "low",
        damage: "high",
        measure: "Skizze vorab schicken, mündliche Auskunft liegt vor.",
        who: "Jonas Falk",
        isOver: "watched",
      },
      {
        title: "Zu wenige Menschen sagen für Gespräche zu",
        result: "Die Ergebnisse wären dünn.",
        chance: "low",
        damage: "middle",
        measure: "24 Gespräche sind geführt.",
        who: "Aylin Berger",
        isOver: "over",
      },
    ],
  },
  start: ({ language, today }) => ({ language, asOf: today }),
  component: ({ config }) => <Risks {...config} />,
});

const steps = ["low", "middle", "high"] as const;
const tones: Record<number, Tone> = {
  1: "good",
  2: "good",
  3: "waiting",
  4: "waiting",
  6: "bad",
  9: "bad",
};
const areas: Record<number, string> = {
  1: "#e6f4ea",
  2: "#e6f4ea",
  3: "#fdf1dc",
  4: "#fdf1dc",
  6: "#fbe9e7",
  9: "#f6cfca",
};

function Risks({ asOf, risks }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  if (!record) return null;
  const names = { low: t("Gering", "Low"), middle: t("Mittel", "Medium"), high: t("Hoch", "High") };
  const states = {
    open: t("Offen", "Open"),
    watched: t("Im Griff", "Under control"),
    over: t("Vorbei", "Over"),
  };
  const weight = (level: (typeof steps)[number]) => steps.indexOf(level) + 1;
  const sorted = risks
    .map((risk) => ({ ...risk, score: weight(risk.chance) * weight(risk.damage) }))
    .sort((a, b) => Number(a.isOver === "over") - Number(b.isOver === "over") || b.score - a.score)
    .map((risk, index) => ({ ...risk, number: index + 1 }));
  const open = sorted.filter(({ isOver }) => isOver !== "over");
  return (
    <Sheet
      orientation="landscape"
      kicker={t("Risikoliste", "Risk register")}
      title={record.title}
      lead={asOf && `${t("Stand vom", "As of")} ${day(asOf, "long")}`}
    >
      {risks.length > 0 && (
        <Row together style={{ gap: 34, marginBottom: 12 }}>
          <Box style={{ width: 330 }}>
            {[...steps].reverse().map((damage) => (
              <Row key={damage} style={{ gap: 3, marginBottom: 3 }}>
                <Text style={{ width: 52, fontSize: 8, color: GREY, paddingTop: 9 }}>
                  {names[damage]}
                </Text>
                {steps.map((chance) => (
                  <Row
                    key={chance}
                    style={{
                      flex: 1,
                      height: 34,
                      borderRadius: 4,
                      gap: 7,
                      flexWrap: "wrap",
                      alignItems: "center",
                      alignContent: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      backgroundColor: areas[weight(chance) * weight(damage)] ?? "#ffffff",
                    }}
                  >
                    {open
                      .filter((risk) => risk.chance === chance && risk.damage === damage)
                      .map(({ number }) => (
                        <Text key={number} style={{ fontWeight: 700 }}>
                          {number}
                        </Text>
                      ))}
                  </Row>
                ))}
              </Row>
            ))}
            <Row style={{ gap: 3 }}>
              <Box style={{ width: 52 }} />
              {steps.map((chance) => (
                <Text
                  key={chance}
                  style={{ flex: 1, fontSize: 8, color: GREY, textAlign: "center" }}
                >
                  {names[chance]}
                </Text>
              ))}
            </Row>
          </Box>
          <Box style={{ flex: 1, justifyContent: "center", gap: 5 }}>
            <Text style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
              {open.length === 1
                ? t("Ein offenes Risiko", "One open risk")
                : t(`${open.length} offene Risiken`, `${open.length} open risks`)}
            </Text>
            <Text>
              {t(
                `${open.filter(({ score }) => score > 4).length} davon sind ernst`,
                `${open.filter(({ score }) => score > 4).length} of them are serious`,
              )}
            </Text>
            <Small>
              {t(
                "Nach oben: wie schlimm es wäre. Nach rechts: wie wahrscheinlich es ist. Die Zahlen sind die aus der Liste.",
                "Upwards: how bad it would be. To the right: how likely it is. The numbers are those of the list.",
              )}
            </Small>
          </Box>
        </Row>
      )}
      {sorted.length > 0 && (
        <Table
          size={8.8}
          columns={[
            { title: t("Nr.", "No."), width: 18 },
            { title: t("Was passieren könnte", "What could happen"), share: 1.1 },
            { title: t("Was das hieße", "What that would mean") },
            { title: t("Was wir dagegen tun", "What we do about it"), share: 1.2 },
            { title: t("Wer", "Who"), width: 74 },
            { title: t("Gewicht", "Weight"), width: 44 },
            { title: t("Stand", "Status"), width: 60 },
          ]}
          rows={sorted.map(({ number, title, result, measure, who, score, isOver }) => [
            number,
            <Text key="title" style={{ fontSize: 8.8, fontWeight: 600 }}>
              {title}
            </Text>,
            result,
            measure,
            who,
            <Status key="score" tone={tones[score] ?? "idle"}>{`${score} / 9`}</Status>,
            states[isOver],
          ])}
        />
      )}
    </Sheet>
  );
}
