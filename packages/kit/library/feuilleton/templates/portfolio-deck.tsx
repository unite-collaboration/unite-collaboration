import { Deck, type Slide, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Portfolio deck", de: "Portfolio-Deck" },
  description: {
    en: "Shows selected work: large pictures, a few words about each project, and who made it.",
    de: "Zeigt ausgewählte Arbeiten: große Bilder, wenige Worte zu jedem Projekt und wer es gemacht hat.",
  },
  records: ["document"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Ausgewählte Arbeiten, 2023 bis 2026",
        title: "Wir hören zu und bauen dann",
        lead: "Forschung und Gestaltung für Orte, an denen Menschen einander begegnen.",
        picture: "",
        tone: "red",
      },
      {
        layout: "columns",
        kicker: "Was wir tun",
        title: "Von der Frage bis zur Tafel an der Wand",
        columns: [
          { title: "Forschen", text: "Gespräche und Beobachtung vor Ort, nie aus der Ferne." },
          { title: "Gestalten", text: "Orientierung, Räume, Schrift und Bild." },
          { title: "Begleiten", text: "Wir kommen wieder und sehen nach, was wirkt." },
        ],
      },
      { layout: "full", picture: "", title: "Hafen & Söhne, Linz", tone: "blue" },
      {
        layout: "picture",
        kicker: "Auftritt und Orientierung, 2026",
        title: "Ein Laden, der dich beim Namen nennt",
        text: "Neue Tafel am Eingang, ein Beratungstisch am Fenster und Zeiten, die überall gleich sind. Drei Monate später kommen fast doppelt so viele Menschen ein zweites Mal.",
        picture: "",
        side: "right",
      },
      { layout: "full", picture: "", title: "Lesesaal Lindengasse, Wien", tone: "ochre" },
      {
        layout: "picture",
        kicker: "Raum und Schrift, 2025",
        title: "Leise Schilder für einen lauten Raum",
        text: "Früher hingen hier vierzig Verbote. Heute sagen neun Tafeln, was erlaubt ist. Entstanden mit den Menschen, die jeden Nachmittag dort sitzen.",
        picture: "",
        side: "left",
      },
      { layout: "full", picture: "", title: "Wanderkarte Nordufer", tone: "green" },
      {
        layout: "picture",
        kicker: "Karte und Zeichen, 2024",
        title: "Neun Kilometer, ein Blatt Papier",
        text: "Eine Karte zum Einstecken, auf der steht, wo man sitzen kann. Die Bänke haben Anrainer gezählt. Sie ist jetzt in der dritten Auflage.",
        picture: "",
        side: "right",
      },
      {
        layout: "quote",
        words: "Sie haben erst gar nichts gezeichnet. Sie haben sich hingesetzt und zugehört.",
        name: "Mira Sommer, Hafen & Söhne",
        picture: "",
        tone: "ink",
      },
      {
        layout: "people",
        kicker: "Studio",
        title: "Mit wem du es zu tun hast",
        people: [
          { name: "Aylin Berger", role: "Forschung", picture: "" },
          { name: "Jonas Falk", role: "Gestaltung", picture: "" },
        ],
      },
      {
        layout: "statement",
        kicker: "hallo@nordlicht.example",
        words: "Erzählt uns von eurem Ort.",
        tone: "red",
      },
    ],
  },
  start: ({ record, own, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const sections = record ? sectionsOf(record.text) : [];
    // Each work gets a large picture and a slide with words. The headings of the document are the works.
    const works = slidesFrom("", sections, language)
      .slice(1, -1)
      .flatMap((slide): Slide[] =>
        slide.layout === "picture"
          ? [
              {
                layout: "full",
                picture: slide.picture,
                title: shorten(slide.title, 70),
                tone: "blue",
              },
              { ...slide, picture: "" },
            ]
          : [slide],
      );
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: t("Ausgewählte Arbeiten", "Selected work"),
          title: shorten(record?.title || own.name, 80),
          lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 160),
          picture: "",
          tone: "red",
        },
        {
          layout: "columns",
          kicker: t("Was wir tun", "What we do"),
          title: t("Wofür man uns holt", "What people come to us for"),
          columns: [1, 2, 3].map((number) => ({
            title: `${t("Leistung", "Service")} ${number}`,
            text: "",
          })),
        },
        ...works,
        {
          layout: "full",
          picture: "",
          title: t("Name der Arbeit, Ort", "Name of the work, place"),
          tone: "green",
        },
        {
          layout: "picture",
          kicker: t("Was, für wen, wann", "What, for whom, when"),
          title: t("Was war das Besondere daran?", "What was special about it?"),
          text: "",
          picture: "",
          side: "right",
        },
        {
          layout: "statement",
          kicker: own.email.slice(0, 50),
          words: t("Erzählt uns, was ihr vorhabt.", "Tell us what you are planning."),
          tone: "red",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
