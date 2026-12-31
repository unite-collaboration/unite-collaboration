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
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Company profile", de: "Unternehmensprofil" },
  description: {
    en: "Your own company on three pages to hand out: who you are, what you do, for whom and with whom.",
    de: "Das eigene Unternehmen auf drei Seiten zum Weitergeben: wer ihr seid, was ihr tut, für wen und mit wem.",
  },
  records: [],
  config: z.strictObject({
    language: language(),
    title: line({ en: "What you stand for", de: "Wofür ihr steht" }, { max: 70 }),
    about: text({ en: "Who you are", de: "Wer ihr seid" }, { max: 700 }),
    services: list(
      { en: "What you do", de: "Was ihr tut" },
      group(
        { en: "Service", de: "Leistung" },
        {
          title: line({ en: "Title", de: "Titel" }, { max: 30 }),
          text: text({ en: "Text", de: "Text" }, { max: 190 }),
        },
      ),
      { max: 6 },
    ),
    numbers: list(
      { en: "Numbers", de: "Zahlen" },
      group(
        { en: "Number", de: "Zahl" },
        {
          value: line({ en: "Number", de: "Zahl" }, { max: 7 }),
          label: line({ en: "What it is", de: "Was sie sagt" }, { max: 50 }),
        },
      ),
      { max: 3 },
    ),
    customers: line({ en: "Whom you work for", de: "Für wen ihr arbeitet" }, { max: 220 }),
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
      { max: 6 },
    ),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    title: "Wir hören zu und bauen dann",
    about:
      "Studio Nordlicht forscht und gestaltet für Orte, an denen Menschen einander begegnen: Läden, Bibliotheken, Wartezimmer. Wir beginnen nie mit einer Skizze, sondern mit einem Stuhl und einer Frage.\n\nGegründet 2017 in der Lindengasse, arbeiten wir heute zu siebt. Die Hälfte von uns hat einmal hinter einem Tresen gestanden. Das merkt man, hoffen wir.",
    services: [
      {
        title: "Fragen",
        text: "Gespräche und Beobachtung vor Ort. Danach wisst ihr, warum jemand kommt, und warum nicht.",
      },
      {
        title: "Orientierung",
        text: "Schilder, Tafeln und Karten, die man versteht, ohne stehen zu bleiben.",
      },
      {
        title: "Räume",
        text: "Kleine Umbauten mit großer Wirkung, meistens beginnend mit einem Tisch.",
      },
      { title: "Schulung", text: "Ein halber Tag, nach dem euer Team selbst gute Fragen stellt." },
    ],
    numbers: [
      { value: "2017", label: "gegründet, in Wien" },
      { value: "61", label: "Orte haben wir verändert" },
      { value: "88 %", label: "unserer Kunden kommen wieder" },
    ],
    customers: "Hafen & Söhne, Lesesaal Lindengasse, Wanderverein Nordufer, Bäckerei am Steg",
    people: [
      { name: "Aylin Berger", role: "Gründerin, Forschung", picture: "" },
      { name: "Jonas Falk", role: "Räume und Orientierung", picture: "" },
      { name: "Mira Sommer", role: "Handel und Schulung", picture: "" },
    ],
    picture: "",
    tone: "red",
  },
  start: ({ language }) => ({
    language,
    title: language === "de" ? "Wofür wir stehen" : "What we stand for",
    services: [1, 2, 3].map((number) => ({
      title: `${language === "de" ? "Leistung" : "Service"} ${number}`,
      text: "",
    })),
    tone: "red",
  }),
  component: ({ config }) => {
    const { own, t } = useAsset();
    const { title, about, services, numbers, customers, people, tone } = config;
    const hasServices = services.length > 0 || numbers.length > 0;
    return (
      <>
        <Canvas tone={tone} padding={0}>
          <Row style={{ height: mm(297) }}>
            <Photo
              src={config.picture}
              seed={own.name + title}
              columns={3}
              rows={14}
              style={{ width: 180, height: mm(297) }}
            />
            <Box style={{ flex: 1, padding: 40, justifyContent: "space-between" }}>
              <Brand size={15} height={34} />
              <Box>
                <Headline size={sizeFor(title, 70, 26)}>{title}</Headline>
                <Box style={{ marginTop: 24 }}>
                  <Body size={12.5}>{about}</Body>
                </Box>
              </Box>
            </Box>
          </Row>
        </Canvas>
        {hasServices && (
          <Canvas tone="paper" padding={40}>
            {services.length > 0 && (
              <Headline size={services.length > 4 ? 44 : 64} style={{ marginBottom: 26 }}>
                {t("Was wir tun", "What we do")}
              </Headline>
            )}
            {services.map((service, index) => (
              <Box key={String(index)}>
                <Rule />
                <Row
                  style={{
                    gap: 20,
                    paddingTop: services.length > 4 ? 10 : 18,
                    paddingBottom: services.length > 4 ? 11 : 40,
                  }}
                >
                  <Headline size={services.length > 4 ? 20 : 26} style={{ width: 190 }}>
                    {service.title}
                  </Headline>
                  <Box style={{ flex: 1 }}>
                    <Body size={services.length > 4 ? 11 : 14}>{service.text}</Body>
                  </Box>
                </Row>
              </Box>
            ))}
            <Box style={{ flex: 1 }} />
            <Numbers
              items={numbers}
              size={numbers.some(({ value }) => value.length > 5) ? 28 : 56}
            />
          </Canvas>
        )}
        <Canvas tone="ink" padding={40}>
          {people.length > 0 && (
            <Headline size={42} style={{ marginBottom: 26 }}>
              {t("Mit wem ihr es zu tun habt", "The people you will meet")}
            </Headline>
          )}
          <Row style={{ flexWrap: "wrap", rowGap: 22 }}>
            {people.map(({ name, role, picture }, index) => (
              <Box key={String(index)} style={{ width: "33.3%", paddingRight: 14 }}>
                <Portrait src={picture} name={name} size={people.length > 3 ? 92 : 118} />
                <Headline size={16} style={{ marginTop: 10 }}>
                  {name}
                </Headline>
                <Caption size={9}>{role}</Caption>
              </Box>
            ))}
          </Row>
          <Box style={{ flex: 1, justifyContent: "center" }}>
            {customers && (
              <Box>
                <Kicker>{t("Für wen wir arbeiten", "Whom we work for")}</Kicker>
                <Lead size={customers.length > 110 ? 16 : 22} style={{ marginTop: 0 }}>
                  {customers}
                </Lead>
              </Box>
            )}
          </Box>
          <Area tone={tone} style={{ padding: 22 }}>
            <Headline size="s">{own.name}</Headline>
            <Row style={{ gap: 20, marginTop: 10 }}>
              <Body size={11} style={{ width: 200 }}>
                {own.address.join("\n")}
              </Body>
              <Body size={11}>
                {[own.phone, own.email, own.website].filter(Boolean).join("\n")}
              </Body>
            </Row>
          </Area>
        </Canvas>
      </>
    );
  },
});
