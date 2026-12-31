import {
  Area,
  Body,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Photo,
  Portrait,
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

export default defineTemplate({
  name: { en: "Press kit", de: "Pressemappe" },
  description: {
    en: "A company for the press on two pages: who it is, facts, people, sentences to copy and whom to call.",
    de: "Ein Unternehmen für die Presse auf zwei Seiten: wer es ist, Fakten, Menschen, Texte zum Übernehmen und wen man anruft.",
  },
  records: ["company"],
  config: z.strictObject({
    language: language(),
    name: line({ en: "Name", de: "Name" }, { max: 40 }),
    claim: text({ en: "In one sentence", de: "In einem Satz" }, { max: 110 }),
    facts: list(
      { en: "Facts", de: "Fakten" },
      group(
        { en: "Fact", de: "Angabe" },
        {
          label: line({ en: "What", de: "Was" }, { max: 20 }),
          value: line({ en: "Answer", de: "Angabe" }, { max: 50 }),
        },
      ),
      { max: 8 },
    ),
    short: text({ en: "Short text to copy", de: "Kurzer Text zum Übernehmen" }, { max: 260 }),
    long: text({ en: "Long text to copy", de: "Langer Text zum Übernehmen" }, { max: 800 }),
    people: list(
      { en: "People", de: "Menschen" },
      group(
        { en: "Person", de: "Person" },
        {
          name: line({ en: "Name", de: "Name" }, { max: 32 }),
          role: line({ en: "Role", de: "Aufgabe" }, { max: 40 }),
          picture: image({ en: "Face", de: "Gesicht" }),
        },
      ),
      { max: 3 },
    ),
    contact: line({ en: "Press contact", de: "Pressekontakt" }, { max: 60 }),
    reach: line({ en: "Phone and mail", de: "Telefon und Mail" }, { max: 80 }),
    pictures: line({ en: "Where pictures are", de: "Wo die Bilder liegen" }, { max: 80 }),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    name: "Hafen & Söhne",
    claim: "Der Laden am Linzer Ufer, in dem man dich beim Namen kennt.",
    facts: [
      { label: "Gegründet", value: "1962 von Anton Hafen" },
      { label: "Sitz", value: "Uferstraße 48, 4020 Linz" },
      { label: "Geführt von", value: "der dritten Generation" },
      { label: "Team", value: "14 Menschen, zwei davon in Ausbildung" },
      { label: "Sortiment", value: "Werkzeug, Seile, Farben, Küchengerät" },
      { label: "Geöffnet", value: "Dienstag bis Samstag, 9 bis 19 Uhr" },
      { label: "Website", value: "hafen.example" },
    ],
    short:
      "Hafen & Söhne verkauft seit 1962 am Linzer Ufer Werkzeug, Seile, Farben und Küchengerät. Bekannt ist der Laden für seine Beratung an einem Tisch am Fenster.",
    long: "Hafen & Söhne wurde 1962 als Schiffsausstatter am Linzer Ufer gegründet. Als die Frachter weniger wurden, blieben die Menschen aus der Nachbarschaft: Sie brauchten Farbe, Schrauben und jemanden, der weiß, welche passt.\n\nHeute führt die dritte Generation den Laden mit 14 Menschen. Seit März 2026 steht am Fenster ein Tisch, an dem niemand etwas kaufen muss. Samstags wird dort beraten, gefragt und manchmal repariert.",
    people: [
      { name: "Mira Sommer", role: "Leitung Marketing", picture: "" },
      { name: "Jonas Falk", role: "Sortiment und Einkauf", picture: "" },
    ],
    contact: "Mira Sommer",
    reach: "+43 660 123 45 67, mira.sommer@hafen.example",
    pictures: "Logo und Bilder: hafen.example/presse",
    picture: "",
    tone: "red",
  },
  start: ({ record, own, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const about = record?.company ?? own;
    const sections = record ? sectionsOf(record.text) : [];
    const paragraphs = sections.flatMap((section) => section.paragraphs);
    const [person] = record?.people ?? [];
    const fields = record?.fields ?? {};
    return {
      language,
      name: shorten(record?.title || about.name, 40),
      claim: "",
      facts: [
        { label: t("Sitz", "Based in"), value: about.address.join(", ") },
        { label: t("Branche", "Industry"), value: String(fields.industry ?? "") },
        { label: t("Tätig in", "Works in"), value: String(fields.region ?? "") },
        { label: "Website", value: about.website },
        { label: "E-Mail", value: about.email },
      ]
        .filter(({ value }) => value)
        .map(({ label, value }) => ({ label, value: shorten(value, 50) })),
      short: shorten(paragraphs[0] ?? "", 260),
      long: shorten(paragraphs.join(" "), 800),
      people: (record?.people ?? []).slice(0, 3).map(({ name, role }) => ({
        name: shorten(name, 32),
        role: shorten(role, 40),
        picture: "",
      })),
      contact: shorten(person?.name ?? "", 60),
      reach: shorten([person?.phone, person?.email].filter(Boolean).join(", "), 80),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "red",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { name, claim, facts, short, long, people, contact, reach, pictures, tone } = config;
    return (
      <>
        <Canvas tone={tone} padding={0}>
          <Box style={{ padding: 40, paddingBottom: 30 }}>
            <Kicker style={{ fontSize: 10.5 }}>{t("Pressemappe", "Press kit")}</Kicker>
            <Headline size={sizeFor(name, 86, 16)}>{name}</Headline>
            <Lead size={19} style={{ marginTop: 16, maxWidth: 420 }}>
              {claim}
            </Lead>
          </Box>
          <Photo
            src={config.picture}
            seed={name}
            columns={10}
            rows={4}
            style={{ height: 210, width: mm(210) }}
          />
          <Area tone="paper" style={{ flex: 1, paddingHorizontal: 40, paddingTop: 24 }}>
            {facts.length > 0 && (
              <Headline size="s" style={{ marginBottom: 6 }}>
                {t("Auf einen Blick", "At a glance")}
              </Headline>
            )}
            {facts.map(({ label, value }, index) => (
              <Box key={String(index)}>
                {index > 0 && <Rule />}
                <Row style={{ paddingVertical: 4.5, alignItems: "center" }}>
                  <Caption size={9} style={{ width: 130 }}>
                    {label}
                  </Caption>
                  <Box style={{ flex: 1 }}>
                    <Body size={11}>{value}</Body>
                  </Box>
                </Row>
              </Box>
            ))}
          </Area>
        </Canvas>
        <Canvas tone="paper" padding={0}>
          <Box style={{ flex: 1, padding: 40, paddingBottom: 20 }}>
            {(short || long) && (
              <Headline size="m">{t("Texte zum Übernehmen", "Texts to copy")}</Headline>
            )}
            <Box style={{ marginTop: 18, gap: 20 }}>
              {[
                [t("Kurz", "Short"), short],
                [t("Lang", "Long"), long],
              ].map(
                ([label, words]) =>
                  words && (
                    <Row key={label} style={{ gap: 20 }}>
                      <Box style={{ width: 90 }}>
                        <Caption size={9}>{label as string}</Caption>
                        <Caption
                          size={8}
                        >{`${words.length} ${t("Zeichen", "characters")}`}</Caption>
                      </Box>
                      <Box style={{ flex: 1 }}>
                        <Body size={12}>{words}</Body>
                      </Box>
                    </Row>
                  ),
              )}
            </Box>
            <Box style={{ flex: 1, justifyContent: "center" }}>
              <Row style={{ gap: 20 }}>
                {people.map((person, index) => (
                  <Box key={String(index)} style={{ flex: 1 }}>
                    <Portrait src={person.picture} name={person.name} size={104} />
                    <Headline size={16} style={{ marginTop: 10 }}>
                      {person.name}
                    </Headline>
                    <Caption size={9}>{person.role}</Caption>
                  </Box>
                ))}
              </Row>
            </Box>
          </Box>
          {(contact || reach || pictures) && (
            <Area tone={tone} style={{ paddingHorizontal: 40, paddingVertical: 28 }}>
              <Kicker>{t("Pressekontakt", "Press contact")}</Kicker>
              <Headline size="m">{contact}</Headline>
              <Body size={13} style={{ marginTop: 6 }}>
                {reach}
              </Body>
              <Caption size={9} style={{ marginTop: 8 }}>
                {pictures}
              </Caption>
            </Area>
          )}
        </Canvas>
      </>
    );
  },
});
