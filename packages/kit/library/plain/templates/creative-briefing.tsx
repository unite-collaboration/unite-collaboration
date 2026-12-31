import {
  Card,
  Columns,
  GREY,
  Heading,
  P,
  Points,
  Quote,
  Sheet,
  Table,
  useColors,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  Inline,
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

const words = (en: string, de: string, max = 900) => text({ en, de }, { max });
const entries = (en: string, de: string) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 140 }), { max: 6 });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 80 }),
  message: words("The one message", "Die eine Botschaft", 160),
  background: words("What it is about", "Worum es geht"),
  audience: words("Whom we want to reach", "Wen wir erreichen wollen"),
  insight: words("What they say or think", "Was sie sagen oder denken", 220),
  effect: words("What they do afterwards", "Was sie danach tun sollen", 300),
  tone: list(
    { en: "How it sounds", de: "Wie es klingt" },
    group(
      { en: "Pair", de: "Paar" },
      {
        is: line({ en: "It is", de: "Es ist" }, { max: 24 }),
        not: line({ en: "But not", de: "Aber nicht" }, { max: 24 }),
      },
    ),
    { max: 4 },
  ),
  must: entries("Has to be in it", "Muss dabei sein"),
  never: entries("Please do not", "Bitte nicht"),
  formats: list(
    { en: "What we need", de: "Was wir brauchen" },
    group(
      { en: "Piece", de: "Stück" },
      {
        title: line({ en: "What", de: "Was" }, { max: 80 }),
        format: line({ en: "Format", de: "Format" }, { max: 80 }),
        on: day({ en: "Until", de: "Bis" }),
      },
    ),
    { max: 20 },
  ),
  budget: line({ en: "Budget", de: "Budget" }, { max: 60 }),
  approval: line({ en: "Who approves", de: "Wer freigibt" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Creative briefing", de: "Kreativbriefing" },
  description: {
    en: "What a design team has to know: one message, whom it is for, how it sounds, and what is needed until when.",
    de: "Was ein Kreativteam wissen muss: eine Botschaft, für wen, in welchem Ton und was bis wann gebraucht wird.",
  },
  records: ["project", "opportunity"],
  config,
  example: {
    language: "de",
    title: "Eröffnung am Hafen",
    message: "Hier hat jemand Zeit für dich.",
    background:
      "Ende Juni zeigt sich der Laden am Hafen neu. Zur Eröffnung sollen Menschen kommen, die bisher vorbeigegangen sind.",
    audience:
      "Menschen zwischen 30 und 60, die in der Nähe arbeiten. Sie kennen den Laden von außen und halten ihn für teurer, als er ist.",
    insight: "Ich gehe da nicht hinein, wenn ich nicht genau weiß, was ich will.",
    effect: "In der ersten Juliwoche einfach hineingehen, ohne etwas Bestimmtes zu suchen.",
    tone: [
      { is: "herzlich", not: "anbiedernd" },
      { is: "klar", not: "belehrend" },
      { is: "ruhig", not: "langweilig" },
    ],
    must: ["Öffnungszeiten und Adresse", "Echte Menschen aus dem Team"],
    never: ["Rabatte und Prozentzeichen", "Bilder von leeren Räumen"],
    formats: [
      {
        title: "Plakat für die Haltestellen",
        format: "118,5 × 175 cm, Druckdaten",
        on: "2026-06-05",
      },

      { title: "Drei Motive für soziale Netze", format: "1080 × 1350 px", on: "2026-06-12" },
    ],
    budget: "6.500 € ohne USt",
    approval: "Mira Sommer",
  },
  start: ({ language, record }) => ({
    language,
    title: (record?.title ?? "").slice(0, 80),
    background: shorten(
      sectionsOf(record?.text ?? [])[0]?.paragraphs.join(" ") ||
        String(record?.fields.summary ?? ""),
      900,
    ),
    approval: (record?.contact?.name ?? "").slice(0, 60),
  }),
  component: ({ config }) => <Briefing {...config} />,
});

function Briefing(props: z.output<typeof config>) {
  const {
    title,
    message,
    background,
    audience,
    insight,
    effect,
    tone,
    must,
    never,
    formats,
    budget,
    approval,
  } = props;
  const { record, t, day } = useAsset();
  const { color, on, accent } = useColors();
  const last = formats
    .map((each) => each.on)
    .filter(Boolean)
    .sort()
    .at(-1);
  const parts = [
    [t("Worum es geht", "What it is about"), background],
    [t("Wen wir erreichen wollen", "Whom we want to reach"), audience],
  ] as const;
  const quoted = /^[„“"]/.test(insight) ? insight : t(`„${insight}“`, `“${insight}”`);
  return (
    <Sheet
      kicker={t("Kreativbriefing", "Creative briefing")}
      title={title}
      facts={[
        [t("Für", "For"), record?.company?.name],
        [t("Alles fertig bis", "All done by"), last && day(last, "long")],
        ["Budget", budget],
        [t("Freigabe", "Approval"), approval],
      ]}
    >
      {message && (
        <Box
          together
          style={{
            backgroundColor: color,
            borderRadius: 8,
            paddingVertical: 20,
            paddingHorizontal: 22,
            marginBottom: 14,
          }}
        >
          <Text
            style={{ fontSize: 8, lineHeight: 1.4, fontWeight: 600, color: on, marginBottom: 5 }}
          >
            {t("Die eine Botschaft", "The one message")}
          </Text>
          <Text
            style={{
              fontSize: 23,
              lineHeight: 1.2,
              fontWeight: 700,
              letterSpacing: -0.4,
              color: on,
            }}
          >
            {message}
          </Text>
        </Box>
      )}
      <Columns gap={24}>
        {parts.map(
          ([title, given]) =>
            given && (
              <Box key={title}>
                <Heading level={2}>{title}</Heading>
                <P>{given}</P>
              </Box>
            ),
        )}
      </Columns>
      {insight && (
        <Quote words={quoted} name={t("Was sie sagen oder denken", "What they say or think")} />
      )}
      {effect && (
        <Text style={{ marginTop: 4 }}>
          <Text
            style={{ fontWeight: 600 }}
          >{`${t("Danach sollen sie", "What they do afterwards")}: `}</Text>
          <Inline>{effect}</Inline>
        </Text>
      )}
      {tone.length > 0 && <Heading>{t("Wie es klingt", "How it sounds")}</Heading>}
      <Row together style={{ gap: 10, marginBottom: 12 }}>
        {tone.map(({ is, not }, index) => (
          <Box
            key={String(index)}
            style={{ flex: 1, borderTopWidth: 1.5, borderColor: accent, paddingTop: 6 }}
          >
            <Text style={{ fontSize: 11.5, lineHeight: 1.4, fontWeight: 600 }}>{is}</Text>
            {not && <Text style={{ color: GREY }}>{`${t("nicht", "not")} ${not}`}</Text>}
          </Box>
        ))}
      </Row>
      <Box together>
        <Columns gap={12}>
          {must.some(Boolean) && (
            <Card title={t("Muss dabei sein", "Has to be in it")} tone="good">
              <Points items={must} />
            </Card>
          )}
          {never.some(Boolean) && (
            <Card title={t("Bitte nicht", "Please do not")} tone="bad">
              <Points items={never} />
            </Card>
          )}
        </Columns>
      </Box>
      {formats.length > 0 && <Heading>{t("Was wir brauchen", "What we need")}</Heading>}
      {formats.length > 0 && (
        <Table
          columns={[
            { title: t("Was", "What") },
            { title: "Format" },
            { title: t("Bis", "Until"), width: 66 },
          ]}
          rows={formats.map(({ title, format, on }) => [title, format, on && day(on)])}
        />
      )}
    </Sheet>
  );
}
