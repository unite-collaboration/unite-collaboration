import { GREY, LINE, P, Sheet, Small, useColors } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  Inline,
  language,
  line,
  list,
  money,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const item = group(
  { en: "Entry", de: "Eintrag" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 70 }),
    description: line({ en: "Description", de: "Beschreibung" }, { max: 140 }),
    price: money({ en: "Price", de: "Preis" }),
    unit: line({ en: "Per", de: "Pro" }, { max: 20 }),
  },
);
const section = group(
  { en: "Section", de: "Bereich" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 50 }),
    text: line({ en: "Below it", de: "Darunter" }, { max: 120 }),
    items: list({ en: "Prices", de: "Preise" }, item, { max: 25 }),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  lead: line({ en: "Below it", de: "Darunter" }, { max: 160 }),
  validFrom: day({ en: "Valid from", de: "Gültig ab" }),
  sections: list({ en: "Sections", de: "Bereiche" }, section, { max: 12 }),
  tax: choice(
    { en: "VAT", de: "Umsatzsteuer" },
    {
      net: { en: "Not included", de: "Nicht enthalten" },
      gross: { en: "Included", de: "Enthalten" },
      none: { en: "Say nothing about it", de: "Nichts dazu schreiben" },
    },
  ),
  notes: text({ en: "At the end", de: "Zum Schluss" }, { max: 800 }),
});

export default defineTemplate({
  name: { en: "Price list", de: "Preisliste" },
  description: {
    en: "What you offer and what it costs, in sections, to send along or to put up.",
    de: "Was Sie anbieten und was es kostet, nach Bereichen, zum Mitschicken oder Aushängen.",
  },
  records: [],
  config,
  example: {
    language: "de",
    title: "Preise 2026",
    lead: "Zuhören, ordnen, umsetzen: Das kostet die Arbeit mit uns.",
    validFrom: "2026-01-01",
    sections: [
      {
        title: "Befragen",
        text: "Wir gehen hin und hören zu.",
        items: [
          {
            title: "Interview",
            description: "20 Minuten, mit Notizen",
            price: 12_000,
            unit: "Gespräch",
          },
          { title: "Leitfaden", description: "Mit Testgespräch", price: 64_000, unit: "" },
          { title: "Auswertung", description: "Mit Empfehlungen", price: 9_500, unit: "Stunde" },
        ],
      },
      {
        title: "Zusammenarbeiten",
        text: "Bei Ihnen oder bei uns in Wien.",
        items: [
          { title: "Workshop", description: "Bis zu zwölf Personen", price: 145_000, unit: "Tag" },
          { title: "Kurzer Workshop", description: "Bis zu vier Stunden", price: 82_000, unit: "" },
        ],
      },
      {
        title: "Begleiten",
        text: "Für alles, was danach kommt.",
        items: [
          {
            title: "Betreuung",
            description: "Fünf Stunden und ein Termin",
            price: 45_000,
            unit: "Monat",
          },
          {
            title: "Einzelne Stunde",
            description: "Verrechnet je Viertelstunde",
            price: 11_000,
            unit: "",
          },
        ],
      },
    ],
    tax: "net",
    notes:
      "Fahrten außerhalb von Wien verrechnen wir nach Aufwand. Für Vereine und Schulen gibt es eigene Preise: Fragen Sie uns einfach.",
  },
  start: ({ language, today }) => ({
    language,
    title: language === "de" ? "Preisliste" : "Price list",
    validFrom: today,
    tax: "net",
  }),
  component: ({ config }) => <Prices {...config} />,
});

function Prices({ title, lead, validFrom, sections, tax, notes }: z.output<typeof config>) {
  const { t, day, money } = useAsset();
  const { accent } = useColors();
  const taxes = {
    net: t("Alle Preise ohne Umsatzsteuer.", "All prices are without VAT."),
    gross: t("Alle Preise inklusive Umsatzsteuer.", "All prices include VAT."),
    none: "",
  };
  return (
    <Sheet title={title} lead={lead}>
      {sections.map((section, index) => (
        <Box
          key={String(index)}
          style={{
            marginTop: index ? 14 : 4,
            borderTopWidth: 1.5,
            borderColor: accent,
            paddingTop: 10,
          }}
        >
          {section.items.map((item, at) => (
            <Row key={String(at)} together style={{ gap: 18 }}>
              <Box style={{ width: 140, flexShrink: 0 }}>
                {at === 0 && (
                  <Text style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
                    {section.title}
                  </Text>
                )}
                {at === 0 && <Small style={{ marginTop: 3 }}>{section.text}</Small>}
              </Box>
              <Row
                style={{
                  flex: 1,
                  gap: 12,
                  paddingBottom: 7,
                  marginBottom: 7,
                  ...(at < section.items.length - 1 && {
                    borderBottomWidth: 0.6,
                    borderColor: LINE,
                  }),
                }}
              >
                <Box style={{ flex: 1 }}>
                  <Text style={{ fontWeight: 600 }}>{item.title}</Text>
                  {item.description && (
                    <Text style={{ fontSize: 8.5, color: GREY }}>
                      <Inline>{item.description}</Inline>
                    </Text>
                  )}
                </Box>
                <Box style={{ width: 90, flexShrink: 0 }}>
                  <Text style={{ fontWeight: 600, textAlign: "right" }}>{money(item.price)}</Text>
                  {item.unit && (
                    <Text
                      style={{ fontSize: 8, color: GREY, textAlign: "right" }}
                    >{`${t("pro", "per")} ${item.unit}`}</Text>
                  )}
                </Box>
              </Row>
            </Row>
          ))}
        </Box>
      ))}
      <Box style={{ marginTop: 14 }}>
        <P>{notes}</P>
        <Small>
          {[validFrom && `${t("Gültig ab", "Valid from")} ${day(validFrom, "long")}.`, taxes[tax]]
            .filter(Boolean)
            .join(" ")}
        </Small>
      </Box>
    </Sheet>
  );
}
