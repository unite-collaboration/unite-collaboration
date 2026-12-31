import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Photo,
  sizeFor,
  toneField,
  useTone,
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
  mm,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Project portrait", de: "Projektporträt" },
  description: {
    en: "Introduces a project on a landscape page: a large picture, what it is about, who does it and its milestones.",
    de: "Stellt ein Projekt auf einer Querseite vor: ein großes Bild, worum es geht, wer es macht und seine Etappen.",
  },
  records: ["project"],
  config: z.strictObject({
    language: language(),
    kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 150 }),
    text: text({ en: "Text", de: "Text" }, { max: 420 }),
    people: line({ en: "Who does it", de: "Wer daran arbeitet" }, { max: 110 }),
    steps: list(
      { en: "Milestones", de: "Etappen" },
      group(
        { en: "Milestone", de: "Etappe" },
        {
          when: line({ en: "When", de: "Wann" }, { max: 12 }),
          what: line({ en: "What", de: "Was" }, { max: 50 }),
        },
      ),
      { max: 5 },
    ),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    kicker: "Hafen & Söhne, Linz",
    title: "Neuer Auftritt am Hafen",
    lead: "Ein Laden, den alle kennen, soll endlich auch so aussehen, wie er sich anfühlt.",
    text: "Wir haben vier Wochen lang gefragt, warum Menschen kommen. Die Antwort war immer dieselbe: weil jemand sie kennt. Jetzt bauen wir das sichtbar in den Laden ein, mit einer Tafel voller Namen, einem Tisch am Fenster und Zeiten, die überall gleich sind.",
    people: "Aylin Berger, Jonas Falk und das Team von Hafen & Söhne",
    steps: [
      { when: "März", what: "24 Gespräche im Laden" },
      { when: "April", what: "Tafel am Eingang" },
      { when: "Mai", what: "Tisch am Fenster auf Probe" },
      { when: "Juni", what: "Noch einmal fragen" },
    ],
    picture: "",
    tone: "green",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const [lead = "", ...rest] = sections.flatMap(({ paragraphs }) => paragraphs);
    const tasks = record?.tasks ?? [];
    return {
      language,
      kicker: shorten(record?.company?.name ?? "", 40),
      title: shorten(record?.title ?? "", 60),
      lead: shorten(lead, 150),
      text: shorten(rest.join(" "), 420),
      people: shorten(
        [...new Set(tasks.map(({ assignee }) => assignee))].filter(Boolean).join(", "),
        110,
      ),
      steps: tasks
        .filter(({ dueOn }) => dueOn)
        .sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1))
        .slice(0, 5)
        .map(({ title, dueOn }) => ({
          when: formatDay(dueOn, language, "month").split(" ")[0] ?? "",
          what: shorten(title, 50),
        })),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "green",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { kicker, title, people, steps, picture, tone } = config;
    return (
      <Canvas orientation="landscape" tone={tone} padding={0}>
        <Row style={{ height: mm(210) - (steps.length ? 112 : 0) }}>
          <Photo
            src={picture}
            seed={title}
            columns={6}
            rows={steps.length ? 7 : 9}
            style={{ width: 410, height: "100%" }}
          />
          <Box style={{ flex: 1, paddingHorizontal: 40, paddingTop: 36, paddingBottom: 22 }}>
            <Brand size={11} />
            <Box style={{ flex: 1, justifyContent: "center" }}>
              <Kicker>{kicker}</Kicker>
              <Headline size={sizeFor(title, 54, 26)}>{title}</Headline>
              <Lead size={config.lead.length > 110 ? 13 : 15}>{config.lead}</Lead>
              <Box style={{ marginTop: 14 }}>
                <Body size={config.text.length > 360 ? 10 : 11}>{config.text}</Body>
              </Box>
            </Box>
            <Caption size={8.5}>
              {people && `**${t("Daran arbeiten", "Made by")}** ${people}`}
            </Caption>
          </Box>
        </Row>
        {steps.length > 0 && (
          <Area tone="paper" style={{ height: 112, paddingHorizontal: 40, paddingTop: 22 }}>
            <Row>
              {steps.map(({ when, what }, index) => (
                <Step key={String(index)} when={when} what={what} />
              ))}
            </Row>
          </Area>
        )}
      </Canvas>
    );
  },
});

/** A dot on a line that runs on to the next one. */
function Step({ when, what }: { when: string; what: string }) {
  const { accent, ink } = useTone();
  return (
    <Box style={{ flex: 1, paddingRight: 14 }}>
      <Box style={{ height: 13, justifyContent: "center", marginRight: -14, marginBottom: 7 }}>
        <Box style={{ height: 2, backgroundColor: ink }} />
        <Box
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 13,
            height: 13,
            borderRadius: 7,
            backgroundColor: accent,
          }}
        />
      </Box>
      <Headline size={16}>{when}</Headline>
      <Caption size={9}>{what}</Caption>
    </Box>
  );
}
