import {
  Area,
  Body,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Photo,
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  formatDay,
  group,
  image,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Newsletter", de: "Newsletter" },
  description: {
    en: "News on one page, like the front of a newspaper: one story on top, short ones below, and dates.",
    de: "Neuigkeiten auf einer Seite wie auf dem Titel einer Zeitung: oben eine Geschichte, darunter kurze, dazu Termine.",
  },
  records: ["document"],
  config: z.strictObject({
    language: language(),
    masthead: line({ en: "Name", de: "Name" }, { max: 26 }),
    issue: line({ en: "Issue and day", de: "Ausgabe und Tag" }, { max: 60 }),
    title: line({ en: "Main story", de: "Hauptgeschichte" }, { max: 70 }),
    lead: text({ en: "Introduction", de: "Vorspann" }, { max: 150 }),
    text: text({ en: "Text", de: "Text" }, { max: 460 }),
    picture: image({ en: "Picture", de: "Bild" }),
    news: list(
      { en: "Short news", de: "Kurzmeldungen" },
      group(
        { en: "News", de: "Meldung" },
        {
          title: line({ en: "Title", de: "Titel" }, { max: 40 }),
          text: text({ en: "Text", de: "Text" }, { max: 150 }),
        },
      ),
      { max: 3 },
    ),
    dates: list(
      { en: "Dates", de: "Termine" },
      group(
        { en: "Date", de: "Termin" },
        {
          when: line({ en: "When", de: "Wann" }, { max: 12 }),
          what: line({ en: "What", de: "Was" }, { max: 70 }),
        },
      ),
      { max: 4 },
    ),
    tone: toneField(),
  }),
  example: {
    language: "de",
    masthead: "Nordlicht-Post",
    issue: "Ausgabe 12, April 2026",
    title: "Der Tisch am Fenster bleibt",
    lead: "Vier Wochen sollte er stehen. Jetzt will ihn am Linzer Hafen niemand mehr hergeben.",
    text: "Es war als Versuch gedacht: zwei Stühle, ein Tisch, jemand mit Zeit. Im März haben sich 140 Menschen dazugesetzt, die meisten ohne genau zu wissen, was sie suchen.\n\nHafen & Söhne richtet den Platz nun fest ein. Samstags sitzt dort Jonas Falk und fragt weiter. Was dabei herauskommt, hängt jeden Montag an der Tafel am Eingang.",
    picture: "",
    news: [
      {
        title: "Dritte Auflage der Wanderkarte",
        text: "Zwei Bänke mehr, ein Fehler weniger. Wer die alte Karte zurückbringt, bekommt die neue geschenkt.",
      },
      {
        title: "Wir sind jetzt zu siebt",
        text: "Seit April forscht Mira Sommer an zwei Tagen in der Woche mit uns. Sie kennt den Handel von innen.",
      },
      {
        title: "Freitags ist zu",
        text: "Die Vier-Tage-Woche bleibt. Am Freitag antwortet nur unser Anrufbeantworter, aber sehr freundlich.",
      },
    ],
    dates: [
      { when: "16. April", what: "Offenes Studio, ab 17 Uhr in der Lindengasse 12" },
      { when: "7. Mai", what: "Schulung „Gute Fragen stellen“, noch vier Plätze" },
      { when: "30. Juni", what: "Ergebnisse vom Hafen, Uferstraße 48 in Linz" },
    ],
    tone: "ochre",
  },
  start: ({ record, own, today, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const [first, ...others] = sections.filter(({ title }) => title);
    const wordsOf = (section?: (typeof sections)[number]) =>
      [
        ...(section?.paragraphs ?? []),
        ...(section?.points ?? []).map((point) => (/[.!?]$/.test(point) ? point : `${point}.`)),
      ].join(" ");
    const intro = sections.find(({ title }) => !title)?.paragraphs[0] ?? "";
    return {
      language,
      masthead: own.name.length > 26 ? "Newsletter" : own.name,
      issue: formatDay(today, language, "month"),
      title: shorten(record?.title ?? "", 70),
      lead: shorten(intro, 150),
      text: shorten(wordsOf(first), 460),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      news: others
        .filter(wordsOf)
        .slice(0, 3)
        .map((section) => ({
          title: shorten(section.title, 40),
          text: shorten(wordsOf(section), 150),
        })),
      tone: "ochre",
    };
  },
  component: ({ config }) => {
    const { own, t } = useAsset();
    const { masthead, issue, title, lead, news, dates, picture, tone } = config;
    return (
      <Canvas tone="white" padding={36}>
        <Headline
          size={Math.round(Math.min(74, 880 / Math.max(1, masthead.length)))}
          style={{ textAlign: "center", letterSpacing: -1.5 }}
        >
          {masthead}
        </Headline>
        <Box style={{ marginTop: 8 }}>
          <Rule thick />
          <Row style={{ justifyContent: "space-between", paddingVertical: 5 }}>
            <Caption>{issue}</Caption>
            <Caption>{own.website}</Caption>
          </Row>
          <Rule />
        </Box>
        <Row style={{ gap: 22, marginTop: 18 }}>
          <Box style={{ width: 290 }}>
            <Headline size={sizeFor(title, 50, 26)}>{title}</Headline>
            <Lead size={14}>{lead}</Lead>
          </Box>
          <Box style={{ flex: 1 }}>
            <Photo
              src={picture}
              seed={title}
              columns={6}
              rows={6}
              style={{ height: 205, width: 211 }}
            />
          </Box>
        </Row>
        <Split words={config.text} size={config.text.length > 380 ? 10.5 : 12.5} />
        <Box style={{ flex: 1 }} />
        {news.length > 0 && (
          <Row style={{ gap: 18 }}>
            {news.map((item, index) => (
              <Box key={String(index)} style={{ flex: 1 }}>
                <Rule thick style={{ marginBottom: 9 }} />
                <Headline size={17} style={{ marginBottom: 9 }}>
                  {item.title}
                </Headline>
                <Body size={10}>{item.text}</Body>
              </Box>
            ))}
          </Row>
        )}
        {dates.length > 0 && (
          <Area
            tone={tone}
            style={{
              marginHorizontal: -36,
              marginTop: 22,
              paddingHorizontal: 36,
              paddingVertical: 17,
            }}
          >
            <Kicker>{t("Termine", "Dates")}</Kicker>
            <Box style={{ gap: 5 }}>
              {dates.map(({ when, what }, index) => (
                <Row key={String(index)} style={{ gap: 14, alignItems: "center" }}>
                  <Headline size={12.5} style={{ width: 104 }}>
                    {when}
                  </Headline>
                  <Box style={{ flex: 1 }}>
                    <Body size={11}>{what}</Body>
                  </Box>
                </Row>
              ))}
            </Box>
          </Area>
        )}
        <Caption style={{ marginTop: 14, textAlign: "center" }}>
          {[own.name, ...own.address, own.email].filter(Boolean).join("  ·  ")}
        </Caption>
      </Canvas>
    );
  },
});

/** Two columns: the first half of the paragraphs, and the others. */
function Split({ words, size }: { words: string; size: number }) {
  const parts = words.split(/\n\s*\n/).filter((part) => part.trim());
  if (parts.length < 2)
    return (
      <Box style={{ marginTop: 16 }}>
        <Body size={size}>{words}</Body>
      </Box>
    );
  const half = Math.ceil(parts.length / 2);
  return (
    <Row style={{ gap: 22, marginTop: 14 }}>
      {[parts.slice(0, half), parts.slice(half)].map((column) => (
        <Box key={column[0] ?? ""} style={{ flex: 1 }}>
          <Body size={size}>{column.join("\n\n")}</Body>
        </Box>
      ))}
    </Row>
  );
}
