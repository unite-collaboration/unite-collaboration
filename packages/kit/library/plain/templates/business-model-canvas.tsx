import { GREY, INK, Sheet, useColors } from "@unite/design";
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

const field = (en: string, de: string, hintEn: string, hintDe: string, max = 5) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 50 }), {
    max,
    hint: { en: hintEn, de: hintDe },
  });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 55 }),
  partners: field("Partners", "Partner", "Who helps us", "Wer uns hilft", 5),
  activities: field("Activities", "Aktivitäten", "What we have to do", "Was wir tun müssen", 3),
  resources: field("Resources", "Ressourcen", "What we need for it", "Was wir dafür brauchen", 3),
  value: field("Value", "Nutzen", "Which problem we solve", "Welches Problem wir lösen", 5),
  relations: field(
    "Relationships",
    "Beziehungen",
    "How we stay in touch",
    "Wie wir in Kontakt bleiben",
    3,
  ),
  channels: field("Channels", "Kanäle", "How people find us", "Wie man uns findet", 3),
  customers: field("Customers", "Kundschaft", "For whom we do it", "Für wen wir es tun", 5),
  costs: field("Costs", "Kosten", "What it costs", "Was es kostet", 4),
  income: field("Income", "Einnahmen", "What people pay for", "Wofür gezahlt wird", 4),
});
type Key = Exclude<keyof z.output<typeof config>, "language" | "title">;

export default defineTemplate({
  name: { en: "Business model canvas", de: "Business Model Canvas" },
  description: {
    en: "A business in nine fields on one page across: value, customers, partners, costs and income.",
    de: "Ein Geschäft in neun Feldern auf einer Seite im Querformat: Nutzen, Kundschaft, Partner, Kosten, Einnahmen.",
  },
  records: ["idea", "document"],
  config,
  example: {
    language: "de",
    title: "Beratung am Samstag",
    partners: [
      "Druckerei für Schilder und Karten",
      "Café nebenan, gemeinsam offen",
      "Hausverwaltung am Bahnhof",
    ],
    activities: ["Beraten, ohne zu drängen", "Termine einteilen"],
    resources: ["Vier Menschen mit Erfahrung", "Tisch am Fenster"],
    value: ["Jemand nimmt sich Zeit", "Eine Empfehlung, die hält", "Offen, wenn andere frei haben"],
    relations: ["Dieselbe Person beim nächsten Mal", "Nachfragen nach zwei Wochen"],
    channels: ["Tafel am Eingang", "Termin auf der Website"],
    customers: [
      "Menschen, die unter der Woche arbeiten",
      "Neue in der Nachbarschaft",
      "Wer ein Geschenk sucht",
    ],
    costs: ["Zwei Personen mehr am Samstag", "Einschulung, ein halber Tag"],
    income: ["Verkauf nach der Beratung", "Beratung zu Hause, zum Fixpreis"],
  },
  start: ({ language, record }) => ({
    language,
    title: (record?.title ?? "").slice(0, 55),
    value: [record?.fields.need, record?.fields.product]
      .map((each) => String(each ?? "").replace(/\s+/g, " "))
      .filter((each) => each && each.length <= 50),
  }),
  component: ({ config }) => <Canvas {...config} />,
});

function Canvas({ title, ...fields }: z.output<typeof config>) {
  const { t } = useAsset();
  const { color, accent, pale } = useColors();
  const names: Record<Key, [title: string, question: string]> = {
    partners: [t("Partner", "Partners"), t("Wer hilft uns?", "Who helps us?")],
    activities: [
      t("Aktivitäten", "Activities"),
      t("Was müssen wir tun?", "What do we have to do?"),
    ],
    resources: [
      t("Ressourcen", "Resources"),
      t("Was brauchen wir dafür?", "What do we need for it?"),
    ],
    value: [t("Nutzen", "Value"), t("Welches Problem lösen wir?", "Which problem do we solve?")],
    relations: [
      t("Beziehungen", "Relationships"),
      t("Wie bleiben wir in Kontakt?", "How do we stay in touch?"),
    ],
    channels: [t("Kanäle", "Channels"), t("Wie findet man uns?", "How do people find us?")],
    customers: [t("Kundschaft", "Customers"), t("Für wen tun wir es?", "For whom do we do it?")],
    costs: [t("Kosten", "Costs"), t("Was kostet es?", "What does it cost?")],
    income: [t("Einnahmen", "Income"), t("Wofür wird gezahlt?", "What do people pay for?")],
  };
  const area = (key: Key) => (
    <Box
      key={key}
      style={{
        flexGrow: 1,
        flexBasis: 0,
        borderWidth: 0.4,
        borderColor: "#b9b9c2",
        paddingVertical: 7,
        paddingHorizontal: 9,
        ...(key === "value" && { backgroundColor: pale }),
      }}
    >
      <Text
        style={{
          fontSize: 9.5,
          lineHeight: 1.3,
          fontWeight: 600,
          color: key === "value" ? accent : INK,
        }}
      >
        {names[key][0]}
      </Text>
      <Text style={{ fontSize: 7.2, lineHeight: 1.3, color: GREY, marginBottom: 4 }}>
        {names[key][1]}
      </Text>
      {fields[key].filter(Boolean).map((words, index) => (
        <Row key={String(index)} style={{ gap: 5, marginBottom: 2.5 }}>
          <Box
            style={{
              width: 3.5,
              height: 3.5,
              borderRadius: 1.75,
              backgroundColor: color,
              marginTop: 4,
            }}
          />
          <Text style={{ flex: 1, fontSize: 8.5, lineHeight: 1.3 }}>
            <Inline>{words}</Inline>
          </Text>
        </Row>
      ))}
    </Box>
  );
  const columns: Key[][] = [
    ["partners"],
    ["activities", "resources"],
    ["value"],
    ["relations", "channels"],
    ["customers"],
  ];
  return (
    <Sheet orientation="landscape" single kicker="Business Model Canvas" title={title}>
      <Box style={{ borderWidth: 0.9, borderColor: INK }}>
        <Row style={{ minHeight: 250 }}>
          {columns.map((keys) => (
            <Box key={keys.join()} style={{ flex: 1 }}>
              {keys.map(area)}
            </Box>
          ))}
        </Row>
        <Row style={{ minHeight: 82 }}>
          {area("costs")}
          {area("income")}
        </Row>
      </Box>
    </Sheet>
  );
}
