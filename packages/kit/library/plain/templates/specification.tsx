import {
  Columns,
  GREY,
  Heading,
  LINE,
  P,
  Points,
  Sheet,
  Signatures,
  Small,
  useColors,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const entries = (en: string, de: string, max: number) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 240 }), { max });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 100 }),
  version: line({ en: "Version", de: "Version" }, { max: 20 }),
  on: day({ en: "As of", de: "Stand" }),
  subject: text({ en: "What it is about", de: "Gegenstand" }, { max: 1_500 }),
  services: list(
    { en: "Services", de: "Leistungen" },
    group(
      { en: "Service", de: "Leistung" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 100 }),
        text: text({ en: "What is done", de: "Was getan wird" }, { max: 800 }),
        results: entries("What is handed over", "Was übergeben wird", 8),
        accepted: text({ en: "Complete when", de: "Erfüllt, wenn" }, { max: 300 }),
      },
    ),
    { max: 20 },
  ),
  excluded: entries("Not included", "Nicht enthalten", 8),
  duties: entries("What the customer contributes", "Was der Auftraggeber beiträgt", 8),
  acceptance: text({ en: "Acceptance and changes", de: "Abnahme und Änderungen" }, { max: 1_500 }),
  signatures: flag({ en: "Room for signatures", de: "Platz für Unterschriften" }),
});

export default defineTemplate({
  name: { en: "Statement of work", de: "Leistungsbeschreibung" },
  description: {
    en: "What exactly is delivered, with numbers to refer to, what is not included, and when it counts as done.",
    de: "Was genau geliefert wird, mit Nummern zum Verweisen, was nicht enthalten ist und wann es als erfüllt gilt.",
  },
  records: ["project", "document"],
  config,
  example: {
    language: "de",
    title: "Befragung und Beschilderung am Hafen",
    version: "1.0",
    on: "2026-02-24",
    subject:
      "Das Studio befragt Kundschaft vor Ort und entwickelt daraus die Beschilderung am Eingang. Diese Beschreibung ergänzt das Angebot 117.",
    services: [
      {
        title: "Befragung",
        text: "24 Einzelgespräche vor Ort von je etwa 20 Minuten, an mindestens sechs verschiedenen Tagen, davon zwei Samstage.",
        results: ["Leitfaden, vorab abgestimmt", "Auswertung als PDF, höchstens 20 Seiten"],
        accepted: "24 Gespräche ausgewertet und in einem Termin vorgestellt sind.",
      },
      {
        title: "Entwurf der Beschilderung",
        text: "Zwei Entwürfe für Tafel und Aufsteller. Einer davon wird nach einer Rückmeldung ausgearbeitet.",
        results: ["Zwei Entwürfe als PDF", "Druckdaten des gewählten Entwurfs"],
        accepted: "die Druckerei die Daten ohne Rückfragen annimmt.",
      },
      {
        title: "Begleitung der Montage",
        text: "Abstimmung mit der Druckerei und ein halber Tag vor Ort.",
        results: ["Protokoll mit Fotos"],
        accepted: "",
      },
    ],
    excluded: ["Druck- und Montagekosten", "Genehmigungen von Behörden", "Übersetzungen"],
    duties: [
      "Eine Ansprechperson, die binnen drei Werktagen antwortet",
      "Ein ruhiger Platz für die Gespräche",
      "Logo und Hausschriften als Dateien",
    ],
    acceptance:
      "Jede Leistung wird einzeln abgenommen. Änderungen am Umfang vereinbaren beide Seiten schriftlich, bevor sie umgesetzt werden.",
    signatures: true,
  },
  start: ({ language, record, today }) => {
    const [first, ...others] = sectionsOf(record?.text ?? []);
    return {
      language,
      title: (record?.title ?? "").slice(0, 100),
      version: "1.0",
      on: today,
      subject: shorten(first?.paragraphs.join(" ") ?? "", 1_500),
      services: others.slice(0, 20).map(({ title, paragraphs, points }) => ({
        title: shorten(title, 100),
        text: shorten(paragraphs.join(" "), 800),
        results: points.slice(0, 8).map((point) => shorten(point, 240)),
        accepted: "",
      })),
    };
  },
  component: ({ config }) => <Specification {...config} />,
});

/** Its number stands on the left, so that a sentence can be found by it. */
function Numbered({ number, children }: { number: string; children: React.ReactNode }) {
  return (
    <Row style={{ gap: 8 }}>
      <Text style={{ width: 26, flexShrink: 0, color: GREY }}>{number}</Text>
      <Box style={{ flex: 1 }}>{children}</Box>
    </Row>
  );
}

function Specification(props: z.output<typeof config>) {
  const { title, version, on, subject, services, excluded, duties, acceptance, signatures } = props;
  const { record, own, t, day } = useAsset();
  const { accent } = useColors();
  const customer = record?.company;
  const lists = [
    [t("Nicht enthalten", "Not included"), excluded],
    [t("Was der Auftraggeber beiträgt", "What the customer contributes"), duties],
  ] as const;
  return (
    <Sheet
      kicker={t("Leistungsbeschreibung", "Statement of work")}
      title={title}
      facts={[
        [t("Auftraggeber", "Customer"), customer?.name],
        [t("Auftragnehmer", "Contractor"), own.name],
        ["Version", version],
        [t("Stand", "As of"), on && day(on, "long")],
      ]}
      footer={[title, version && `Version ${version}`].filter(Boolean).join(" · ")}
    >
      {subject && <Heading>{t("Gegenstand", "Subject")}</Heading>}
      <P>{subject}</P>
      {services.length > 0 && <Heading>{t("Leistungen", "Services")}</Heading>}
      {services.map(({ title, text, results, accepted }, index) => {
        const parts = [
          text && "text",
          results.some(Boolean) && "results",
          accepted && "accepted",
        ].filter(Boolean);
        const at = (part: string) => `${index + 1}.${parts.indexOf(part) + 1}`;
        return (
          <Box
            key={String(index)}
            together
            style={{ borderTopWidth: 0.6, borderColor: LINE, paddingTop: 9, paddingBottom: 7 }}
          >
            <Row style={{ gap: 8, marginBottom: 4 }}>
              <Text
                style={{
                  width: 26,
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  fontWeight: 600,
                  color: accent,
                }}
              >
                {index + 1}
              </Text>
              <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 1.4, fontWeight: 600 }}>
                {title}
              </Text>
            </Row>
            {text && (
              <Numbered number={at("text")}>
                <P style={{ marginBottom: 5 }}>{text}</P>
              </Numbered>
            )}
            {results.some(Boolean) && (
              <Numbered number={at("results")}>
                <Text style={{ marginBottom: 3 }}>{t("Übergeben wird:", "Handed over:")}</Text>
                <Points items={results} />
              </Numbered>
            )}
            {accepted && (
              <Numbered number={at("accepted")}>
                <P>{`${t("Erfüllt, wenn", "Complete when")} ${accepted}`}</P>
              </Numbered>
            )}
          </Box>
        );
      })}
      {lists.some(([, items]) => items.some(Boolean)) && (
        <Box together>
          <Columns gap={24}>
            {lists.map(
              ([title, items]) =>
                items.some(Boolean) && (
                  <Box key={title}>
                    <Heading level={2}>{title}</Heading>
                    <Points items={items} />
                  </Box>
                ),
            )}
          </Columns>
        </Box>
      )}
      {acceptance && (
        <Heading level={2}>{t("Abnahme und Änderungen", "Acceptance and changes")}</Heading>
      )}
      <P>{acceptance}</P>
      {signatures && (
        <Box together>
          <Small>
            {t("Beide Seiten bestätigen diesen Umfang.", "Both sides confirm this scope.")}
          </Small>
          <Signatures
            people={[
              {
                name: record?.contact?.name || customer?.name || t("Auftraggeber", "Customer"),
                role: record?.contact?.name ? (customer?.name ?? "") : "",
              },
              { name: own.name },
            ]}
          />
        </Box>
      )}
    </Sheet>
  );
}
