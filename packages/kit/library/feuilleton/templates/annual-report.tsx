import {
  Area,
  Bars,
  Body,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  Lead,
  Numbers,
  Pages,
  Photo,
  Portrait,
  Rule,
  sizeFor,
  toneField,
  useTone,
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
  number,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Annual report", de: "Jahresbericht" },
  description: {
    en: "A year as a booklet: cover, a letter, numbers, and a chapter for each thing worth telling.",
    de: "Ein Jahr als Heft: Titelseite, ein Brief, Zahlen und ein Kapitel für alles, was sich zu erzählen lohnt.",
  },
  records: ["document"],
  config: z.strictObject({
    language: language(),
    year: line({ en: "Year", de: "Jahr" }, { max: 4 }),
    title: line({ en: "Title", de: "Titel" }, { max: 70 }),
    greeting: line({ en: "Above the letter", de: "Über dem Brief" }, { max: 60 }),
    letter: text({ en: "Letter", de: "Brief" }, { max: 1_800 }),
    name: line({ en: "Signed by", de: "Unterschrieben von" }, { max: 50 }),
    role: line({ en: "Role", de: "Rolle" }, { max: 60 }),
    portrait: image({ en: "Face", de: "Gesicht" }),
    numbers: list(
      { en: "Numbers", de: "Zahlen" },
      group(
        { en: "Number", de: "Zahl" },
        {
          value: line({ en: "Number", de: "Zahl" }, { max: 7 }),
          label: line({ en: "What it is", de: "Was sie sagt" }, { max: 60 }),
        },
      ),
      { max: 6 },
    ),
    money: list(
      { en: "Where the money went", de: "Wofür das Geld verwendet wurde" },
      group(
        { en: "Entry", de: "Posten" },
        {
          label: line({ en: "Name", de: "Name" }, { max: 40 }),
          value: number({ en: "Percent", de: "Prozent" }, { min: 0, max: 100 }),
        },
      ),
      { max: 6 },
    ),
    chapters: list(
      { en: "Chapters", de: "Kapitel" },
      group(
        { en: "Chapter", de: "Kapitel" },
        {
          title: line({ en: "Title", de: "Titel" }, { max: 70 }),
          text: text({ en: "Text", de: "Text" }, { max: 1_500 }),
          picture: image({ en: "Picture", de: "Bild" }),
        },
      ),
      { max: 12 },
    ),
    tone: toneField(),
  }),
  example: {
    language: "de",
    year: "2025",
    title: "Ein Jahr mit offenen Ohren",
    greeting: "Liebe Freundinnen und Freunde",
    letter:
      "vor einem Jahr haben wir uns vorgenommen, weniger zu zeichnen und mehr zu fragen. Das klingt für ein Gestaltungsstudio seltsam. Es war die beste Entscheidung seit der Gründung.\n\nWir haben 212 Gespräche geführt, in Läden, Bibliotheken und an einer Bushaltestelle im Regen. Aus jedem haben wir etwas mitgenommen, das in keinem Briefing stand.\n\nNicht alles ist gelungen. Zwei Projekte haben wir abgebrochen, weil niemand sagen konnte, für wen sie sind. Auch davon erzählt dieses Heft.\n\nDanke an alle, die uns ihre Zeit geschenkt haben.",
    name: "Aylin Berger",
    role: "Gründerin, Studio Nordlicht",
    portrait: "",
    numbers: [
      { value: "212", label: "Gespräche in elf Projekten" },
      { value: "7", label: "Menschen im Studio, zwei mehr als 2024" },
      { value: "4", label: "Tage dauert unsere Woche seit März" },
      { value: "88 %", label: "unserer Kunden kommen wieder" },
      { value: "2", label: "Projekte abgebrochen, beide zu Recht" },
      { value: "0", label: "Flüge" },
    ],
    money: [
      { label: "Menschen", value: 68 },
      { label: "Räume in der Lindengasse", value: 14 },
      { label: "Druck und Material", value: 11 },
      { label: "Reisen mit der Bahn", value: 7 },
    ],
    chapters: [
      {
        title: "Neun Tafeln statt vierzig Verbote",
        text: "Im Lesesaal in der Lindengasse hingen vierzig Schilder. Auf fast allen stand, was man nicht darf. Wir haben drei Nachmittage lang nur zugesehen, wer sie liest: niemand.\n\nHeute hängen dort neun Tafeln. Sie sagen, wo man reden, essen und schlafen kann. Seither ist es leiser.",
        picture: "",
      },
      {
        title: "Eine Karte, auf der man sitzen kann",
        text: "Die Wanderkarte vom Nordufer zeigt keine Gipfel, sondern Bänke. Gezählt haben sie die Menschen, die dort wohnen. Die erste Auflage war nach drei Wochen vergriffen.\n\nWir drucken gerade die dritte, mit zwei Bänken mehr.",
        picture: "",
      },
    ],
    tone: "ink",
  },
  start: ({ record, own, today, language }) => ({
    language,
    year: String(Number(today.slice(0, 4)) - 1),
    title: shorten(record?.title ?? "", 70),
    greeting: language === "de" ? "Liebe Leserinnen und Leser" : "Dear readers",
    letter: shorten(
      record
        ? sectionsOf(record.text)
            .filter(({ title }) => !title)
            .flatMap(({ paragraphs }) => paragraphs)
            .join(" ")
        : "",
      1_800,
    ),
    role: own.name.slice(0, 60),
    chapters: (record ? sectionsOf(record.text) : [])
      .filter(
        ({ title, paragraphs, points, picture }) =>
          title && (paragraphs.length || points.length || picture),
      )
      .slice(0, 12)
      .map(({ title, paragraphs, points, picture }) => ({
        title: shorten(title, 70),
        text: shorten(
          [
            ...paragraphs,
            ...points.map((point) => (/[.!?]$/.test(point) ? point : `${point}.`)),
          ].join(" "),
          1_500,
        ),
        picture,
      })),
    tone: "ink",
  }),
  component: ({ config }) => {
    const { own, t } = useAsset();
    const { year, title, greeting, letter, name, role, numbers, money, chapters, tone } = config;
    return (
      <>
        <Canvas tone={tone} padding={44}>
          <Row style={{ justifyContent: "space-between" }}>
            <Brand size={13} />
            <Caption size={10}>{t("Jahresbericht", "Annual report")}</Caption>
          </Row>
          <Year>{year}</Year>
          <Box style={{ flex: 1 }} />
          <Photo
            src={chapters.find(({ picture }) => picture)?.picture ?? ""}
            seed={title + year}
            columns={10}
            rows={5}
            style={{ height: 254, width: 507, marginBottom: 26 }}
          />
          <Headline size={sizeFor(title, 44, 40)}>{title}</Headline>
        </Canvas>
        {(letter || numbers.length > 0 || money.length > 0) && (
          <Pages running={`${t("Jahresbericht", "Annual report")} ${year}`}>
            {letter && (
              <>
                <Lead size={30} style={{ marginTop: 40, marginBottom: 24 }}>
                  {greeting && `${greeting},`}
                </Lead>
                <Body size={14}>{letter}</Body>
              </>
            )}
            {name && (
              <Row together style={{ gap: 14, alignItems: "center", marginTop: 26 }}>
                <Portrait src={config.portrait} name={name} size={56} />
                <Box style={{ flex: 1 }}>
                  <Headline size={15}>{name}</Headline>
                  <Caption size={9}>{role}</Caption>
                </Box>
              </Row>
            )}
            {(numbers.length > 0 || money.length > 0) && (
              <Box break={letter !== ""}>
                <Headline size="l" style={{ marginBottom: 22 }}>
                  {t("Das Jahr in Zahlen", "The year in numbers")}
                </Headline>
                <Numbers
                  items={numbers}
                  perRow={2}
                  size={numbers.some(({ value }) => value.length > 5) ? 38 : 64}
                />
                {money.length > 0 && (
                  <Box together style={{ marginTop: 34 }}>
                    <Headline size="s" style={{ marginBottom: 14 }}>
                      {t("Wofür wir Geld ausgegeben haben", "What we spent money on")}
                    </Headline>
                    <Bars items={money} unit="%" />
                  </Box>
                )}
              </Box>
            )}
          </Pages>
        )}
        {chapters.length > 0 && (
          <Pages tone="white" running={`${t("Jahresbericht", "Annual report")} ${year}`}>
            {chapters.map((chapter, index) => (
              <Box key={String(index)} style={{ marginBottom: 34 }}>
                <Box together>
                  <Rule thick style={{ marginBottom: 12 }} />
                  <Kicker>{`${t("Kapitel", "Chapter")} ${index + 1}`}</Kicker>
                  <Headline size="m" style={{ marginBottom: 14 }}>
                    {chapter.title}
                  </Headline>
                </Box>
                {(chapter.picture || index % 2 === 0) && (
                  <Photo
                    src={chapter.picture}
                    seed={chapter.title}
                    columns={12}
                    rows={3}
                    style={{ height: 115, width: mm(162), marginBottom: 14 }}
                  />
                )}
                <Body size={11.5}>{chapter.text}</Body>
              </Box>
            ))}
            <Area tone={tone} together style={{ padding: 18 }}>
              <Brand />
              <Caption style={{ marginTop: 6 }}>
                {[...own.address, own.email, own.phone, own.website].filter(Boolean).join("  ·  ")}
              </Caption>
            </Area>
          </Pages>
        )}
      </>
    );
  },
});

/** As wide as the page allows. */
function Year({ children }: { children: string }) {
  const { accent } = useTone();
  if (!children) return null;
  return (
    <Text
      style={{
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: 204,
        lineHeight: 1,
        letterSpacing: -10,
        marginLeft: -8,
        marginTop: 34,
        color: accent,
      }}
    >
      {children}
    </Text>
  );
}
