import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Numbers,
  Photo,
  PullQuote,
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  image,
  language,
  line,
  list,
  mm,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

const part = (en: string, de: string) => text({ en, de }, { max: 420 });

export default defineTemplate({
  name: { en: "Case study", de: "Fallstudie" },
  description: {
    en: "Two pages about finished work: what was wrong, what you did and what has changed since.",
    de: "Zwei Seiten über eine abgeschlossene Arbeit: was nicht stimmte, was ihr getan habt und was sich seither geändert hat.",
  },
  records: ["project", "document"],
  config: z.strictObject({
    language: language(),
    customer: line({ en: "Customer", de: "Kunde" }, { max: 50 }),
    title: line({ en: "Title", de: "Titel" }, { max: 80 }),
    lead: text({ en: "Below it", de: "Darunter" }, { max: 180 }),
    before: part("Before", "Ausgangslage"),
    work: part("What we did", "Was wir getan haben"),
    after: part("What has changed", "Was sich geändert hat"),
    numbers: list(
      { en: "Numbers", de: "Zahlen" },
      group(
        { en: "Number", de: "Zahl" },
        {
          value: line({ en: "Number", de: "Zahl" }, { max: 8 }),
          label: line({ en: "What it is", de: "Was sie sagt" }, { max: 60 }),
        },
      ),
      { max: 3 },
    ),
    quote: text({ en: "Quote", de: "Zitat" }, { max: 170 }),
    quoted: line({ en: "Who said it", de: "Von wem" }, { max: 60 }),
    services: line({ en: "Services", de: "Leistungen" }, { max: 70 }),
    period: line({ en: "Period", de: "Zeitraum" }, { max: 40 }),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    customer: "Hafen & Söhne",
    title: "Der Laden, der dich beim Namen nennt",
    lead: "Wie ein Tisch am Fenster und eine ehrliche Tafel mehr verändert haben als jede Werbung.",
    before:
      "Hafen & Söhne verkauft seit Jahrzehnten am Linzer Ufer. Viele neue Gesichter kamen, aber die meisten nur einmal. Im Team gab es drei Meinungen, woran das liegt.\n\nAm Samstag standen Menschen vor verschlossener Tür, weil im Netz andere Zeiten standen als am Eingang.",
    work: "Wir haben vier Wochen lang im Laden gefragt, 24 Gespräche an verschiedenen Tagen. Das Team hat die Antworten selbst geordnet.\n\nDaraus wurden drei Dinge: eine Tafel mit Namen und Zeiten, ein Beratungstisch am Fenster und Öffnungszeiten, die überall gleich sind.",
    after:
      "Drei Monate später kommen fast doppelt so viele Menschen ein zweites Mal. Sie bleiben länger, und das Telefon läutet seltener.\n\nDas Team fragt inzwischen selbst weiter, jede Woche fünf Menschen.",
    numbers: [
      { value: "30 %", label: "kommen im selben Monat wieder, vorher 18 %" },
      { value: "17", label: "Minuten bleibt man im Schnitt, vorher elf" },
      { value: "9", label: "Anrufe pro Woche, ob offen ist, vorher 23" },
    ],
    quote: "Wir dachten, es sind die Preise. Nach zwei Tagen wussten wir es besser.",
    quoted: "Mira Sommer, Leitung Marketing",
    services: "Befragung, Orientierung, Gestaltung",
    period: "März bis Juni 2026",
    picture: "",
    tone: "blue",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const [before, work, after] = sections
      .filter(({ paragraphs, points }) => paragraphs.length || points.length)
      .map(({ paragraphs, points }) =>
        shorten(
          [
            ...paragraphs,
            ...points.map((point) => (/[.!?]$/.test(point) ? point : `${point}.`)),
          ].join(" "),
          420,
        ),
      );
    return {
      language,
      customer: shorten(record?.type === "project" ? (record.company?.name ?? "") : "", 50),
      title: shorten(record?.title ?? "", 80),
      before: before ?? "",
      work: work ?? "",
      after: after ?? "",
      quote: shorten(sections.flatMap(({ quotes }) => quotes)[0] ?? "", 170),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "blue",
    };
  },
  component: ({ config }) => {
    const { t, own } = useAsset();
    const { customer, title, picture, numbers, quote, tone } = config;
    const facts = [
      [t("Kunde", "Customer"), customer],
      [t("Leistungen", "Services"), config.services],
      [t("Zeitraum", "Period"), config.period],
    ].filter(([, value]) => value);
    const parts = [
      [t("Ausgangslage", "Before"), config.before],
      [t("Was wir getan haben", "What we did"), config.work],
      [t("Was sich geändert hat", "What has changed"), config.after],
    ].filter(([, words]) => words) as [string, string][];
    const letters = parts.reduce((sum, [, words]) => sum + words.length, 0);
    return (
      <>
        <Canvas tone={tone} padding={0}>
          <Photo
            src={picture}
            seed={title + customer}
            columns={7}
            rows={5}
            style={{ height: 410, width: mm(210) }}
          />
          <Box style={{ flex: 1, padding: 44, justifyContent: "space-between" }}>
            <Box>
              <Kicker style={{ fontSize: 10 }}>
                {[t("Fallstudie", "Case study"), customer].filter(Boolean).join(" · ")}
              </Kicker>
              <Headline size={sizeFor(title, 58, 40)}>{title}</Headline>
              <Lead size={16} style={{ marginTop: 14, maxWidth: 420 }}>
                {config.lead}
              </Lead>
            </Box>
            <Brand />
          </Box>
        </Canvas>
        <Canvas tone="white" padding={44}>
          <Row style={{ gap: 20 }}>
            {facts.map(([label, value]) => (
              <Box key={label} style={{ flex: label === facts[1]?.[0] ? 1.5 : 1 }}>
                <Caption>{label as string}</Caption>
                <Body size={11}>{value as string}</Body>
              </Box>
            ))}
          </Row>
          {facts.length > 0 && <Rule thick style={{ marginTop: 12, marginBottom: 26 }} />}
          <Box style={{ gap: 22 }}>
            {parts.map(([heading, words]) => (
              <Row key={heading} style={{ gap: 20 }}>
                <Headline size={19} style={{ width: 142 }}>
                  {heading}
                </Headline>
                <Box style={{ flex: 1 }}>
                  <Body size={letters > 1_000 ? 10.5 : 12}>{words}</Body>
                </Box>
              </Row>
            ))}
          </Box>
          <Box style={{ flex: 1, justifyContent: "center" }}>
            <Numbers width={507} items={numbers} size={44} />
          </Box>
          {quote && (
            <Area
              tone={tone}
              style={{ marginHorizontal: -44, paddingHorizontal: 44, paddingVertical: 14 }}
            >
              <PullQuote words={quote} name={config.quoted} size={21} />
            </Area>
          )}
          <Caption style={{ marginTop: 16 }}>
            {[own.name, own.email, own.website].filter(Boolean).join("  ·  ")}
          </Caption>
        </Canvas>
      </>
    );
  },
});
