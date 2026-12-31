import { GREY, Heading, P, Points, Quote, Sheet, SOFT, useColors } from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  Image,
  Inline,
  image,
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
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 160 }), { max });
const config = z.strictObject({
  language: language(),
  person: line(
    { en: "With whom", de: "Mit wem" },
    {
      max: 60,
      hint: {
        en: "Such as Customer, 58. No real name without consent",
        de: "Etwa Kundin, 58. Kein echter Name ohne Zustimmung",
      },
    },
  ),
  about: text({ en: "About the person", de: "Über die Person" }, { max: 260 }),
  picture: image({ en: "Picture", de: "Bild" }),
  facts: list(
    { en: "At a glance", de: "Auf einen Blick" },
    group(
      { en: "Fact", de: "Angabe" },
      {
        label: line({ en: "What", de: "Was" }, { max: 30 }),
        value: line({ en: "Value", de: "Angabe" }, { max: 60 }),
      },
    ),
    { max: 6 },
  ),
  summary: text({ en: "In one sentence", de: "In einem Satz" }, { max: 220 }),
  insights: list(
    { en: "What we learned", de: "Was wir gelernt haben" },
    group(
      { en: "Insight", de: "Erkenntnis" },
      {
        title: line({ en: "Insight", de: "Erkenntnis" }, { max: 90 }),
        text: text({ en: "What makes us think so", de: "Woran wir das festmachen" }, { max: 400 }),
        quote: text({ en: "Quote", de: "Zitat" }, { max: 220 }),
      },
    ),
    { max: 8 },
  ),
  needs: entries("What matters to them", "Was ihr oder ihm wichtig ist", 6),
  troubles: entries("What bothers them", "Was stört", 6),
  open: entries("Still open", "Was offen bleibt", 6),
});

export default defineTemplate({
  name: { en: "Interview summary", de: "Interview-Zusammenfassung" },
  description: {
    en: "One conversation on one or two pages: who it was, what we learned, and the sentences to remember.",
    de: "Ein Gespräch auf ein bis zwei Seiten: wer es war, was wir gelernt haben und die Sätze, die bleiben.",
  },
  records: ["meeting"],
  config,
  example: {
    language: "de",
    person: "Kundin, 58",
    about: "Arbeitet zwei Straßen weiter und kommt seit vier Jahren, meistens in der Mittagspause.",
    picture: "",
    facts: [
      { label: "Kommt", value: "etwa zweimal im Monat" },
      { label: "Zum ersten Mal", value: "wegen eines Geschenks" },
      { label: "Dauer", value: "24 Minuten, vor Ort" },
    ],
    summary: "Sie kommt nicht wegen der Auswahl, sondern weil sich jemand an sie **erinnert**.",
    insights: [
      {
        title: "Beratung ist der Grund, wiederzukommen",
        text: "Dreimal erzählt sie von derselben Verkäuferin, kein einziges Mal von einem Produkt.",
        quote: "Ich komme, weil man mich hier kennt.",
      },
      {
        title: "Den Öffnungszeiten traut sie nicht",
        text: "Sie ruft vorher an, seit sie an einem Samstag vor verschlossener Tür stand.",
        quote: "Im Netz steht etwas anderes als an der Tür.",
      },
    ],
    needs: ["Dass jemand Zeit hat", "Dass es schnell geht, wenn sie es eilig hat"],
    troubles: ["Unklare Zeiten am Samstag", "Kein Platz, um etwas abzustellen"],
    open: ["Würde sie einen Termin im Netz buchen?"],
  },
  start: ({ language, record }) => {
    const sections = sectionsOf(record?.text ?? []);
    const [quote = ""] = sections.flatMap(({ quotes }) => quotes);
    return {
      language,
      person: (record?.people[0]?.role ?? "").slice(0, 60),
      summary: shorten(sections[0]?.paragraphs[0] ?? "", 220),
      insights: sections
        .filter(({ title, paragraphs }) => title && paragraphs.length)
        .slice(0, 8)
        .map(({ title, paragraphs }, index) => ({
          title: shorten(title, 90),
          text: shorten(paragraphs.join(" "), 400),
          quote: index ? "" : shorten(quote, 220),
        })),
    };
  },
  component: ({ config }) => <Summary {...config} />,
});

function Summary({
  person,
  about,
  picture,
  facts,
  summary,
  insights,
  needs,
  troubles,
  open,
}: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const { color, accent, pale } = useColors();
  const on = String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10);
  const lists = [
    [t("Was wichtig ist", "What matters"), needs],
    [t("Was stört", "What bothers"), troubles],
  ] as const;
  const rows = [
    ...facts,
    { label: t("Gespräch am", "Talked on"), value: on && day(on, "long") },
  ].filter(({ value }) => value);
  return (
    <Sheet
      kicker={t("Interview-Zusammenfassung", "Interview summary")}
      title={person || record?.title || ""}
    >
      <Row together style={{ gap: 18, backgroundColor: SOFT, borderRadius: 8, padding: 16 }}>
        {picture ? (
          <Image
            src={picture}
            style={{ width: 84, height: 84, borderRadius: 42, objectFit: "cover" }}
          />
        ) : (
          <Box
            style={{
              width: 84,
              height: 84,
              borderRadius: 42,
              backgroundColor: pale,
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            <Box
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: color,
                marginTop: 17,
              }}
            />
            <Box
              style={{
                width: 56,
                height: 50,
                borderRadius: 25,
                backgroundColor: color,
                marginTop: 5,
              }}
            />
          </Box>
        )}
        <Box style={{ flex: 1 }}>
          <P>{about}</P>
          <Row style={{ flexWrap: "wrap", rowGap: 6 }}>
            {rows.map(({ label, value }, index) => (
              <Box key={String(index)} style={{ width: "50%", paddingRight: 10 }}>
                <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY }}>{label}</Text>
                <Text style={{ fontWeight: 500 }}>{value}</Text>
              </Box>
            ))}
          </Row>
        </Box>
      </Row>
      {summary && (
        <Text style={{ fontSize: 14, lineHeight: 1.4, marginTop: 18 }}>
          <Inline>{summary}</Inline>
        </Text>
      )}
      {insights.length > 0 && <Heading>{t("Was wir gelernt haben", "What we learned")}</Heading>}
      {insights.map(({ title, text, quote }, index) => (
        <Row key={String(index)} together style={{ gap: 12, marginBottom: 8 }}>
          <Text
            style={{ width: 16, fontSize: 11.5, lineHeight: 1.4, fontWeight: 700, color: accent }}
          >
            {index + 1}
          </Text>
          <Box style={{ flex: 1 }}>
            <Text style={{ fontSize: 11.5, lineHeight: 1.4, fontWeight: 600, marginBottom: 2 }}>
              {title}
            </Text>
            {text && (
              <Text>
                <Inline>{text}</Inline>
              </Text>
            )}
            {quote && (
              <Quote
                words={
                  quote.startsWith("„") || quote.startsWith("“")
                    ? quote
                    : t(`„${quote}“`, `“${quote}”`)
                }
              />
            )}
          </Box>
        </Row>
      ))}
      <Row style={{ gap: 24 }}>
        {lists.map(
          ([title, items]) =>
            items.some(Boolean) && (
              <Box key={title} style={{ flex: 1 }}>
                <Heading level={2}>{title}</Heading>
                <Points items={items} />
              </Box>
            ),
        )}
      </Row>
      {open.some(Boolean) && <Heading level={2}>{t("Was offen bleibt", "Still open")}</Heading>}
      <Points kind="check" items={open} />
    </Sheet>
  );
}
