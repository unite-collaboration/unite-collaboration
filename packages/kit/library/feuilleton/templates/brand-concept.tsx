import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Brand concept", de: "Markenkonzept" },
  description: {
    en: "What a brand stands for, how it speaks and how it looks, as slides to decide on.",
    de: "Wofür eine Marke steht, wie sie spricht und wie sie aussieht, als Folien zum Entscheiden.",
  },
  records: ["document", "project"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Markenkonzept für Hafen & Söhne",
        title: "Wo man dich kennt",
        lead: "Eine alte Handlung am Wasser, neu erzählt.",
        picture: "",
        tone: "ink",
      },
      {
        layout: "text",
        kicker: "Ausgangspunkt",
        title: "Eine Marke, die schon da ist",
        text: "Seit 1962 steht an der Uferstraße 48 jemand hinter dem Tresen, der sich Namen merkt. Das hat nie jemand aufgeschrieben, aber alle erzählen davon.\n\nWir erfinden nichts dazu. Wir machen sichtbar, **was die Leute ohnehin sagen**.",
      },
      {
        layout: "statement",
        kicker: "Der Kern",
        words: "Hafen & Söhne ist der Laden, der dich beim Namen nennt.",
        tone: "red",
      },
      {
        layout: "columns",
        kicker: "Werte",
        title: "Woran man uns erkennt",
        columns: [
          { title: "Aufmerksam", text: "Wir fragen nach, bevor wir etwas verkaufen." },
          { title: "Geradeheraus", text: "Wir sagen auch, wenn du etwas nicht brauchst." },
          { title: "Beständig", text: "Dieselben Gesichter, dieselben Zeiten, jeden Tag." },
        ],
      },
      {
        layout: "picture",
        kicker: "Für wen",
        title: "Renate kommt am Samstag",
        text: "Sie ist 58, wohnt zehn Minuten entfernt und könnte alles im Netz bestellen. Sie kommt trotzdem, weil jemand fragt, was aus dem Regal vom letzten Mal geworden ist.",
        picture: "",
        side: "left",
      },
      { layout: "chapter", number: "Aa", title: "Wie wir sprechen", tone: "ochre" },
      {
        layout: "columns",
        kicker: "Tonfall",
        title: "Wie am Tresen, nicht wie im Prospekt",
        columns: [
          {
            title: "So klingt es",
            text: "„Komm vorbei, wir schauen uns das an.“ „Heute bis sieben, der Kaffee ist heiß.“",
          },
          {
            title: "So nicht",
            text: "„Ihr kompetenter Partner für individuelle Lösungen.“ „Jetzt Vorteile sichern!“",
          },
        ],
      },
      {
        layout: "full",
        picture: "",
        title: "Formen aus Seilen, Kisten und Wellen",
        tone: "blue",
      },
      {
        layout: "points",
        kicker: "Wo man es sieht",
        title: "Zuerst dort, wo die Leute stehen",
        points: [
          "Tafel am Eingang, mit Namen und Zeiten",
          "Schürzen und Namensschilder für das Team",
          "Taschen, die man gern noch einmal verwendet",
          "Website mit einer einzigen Seite",
        ],
        numbered: "dash",
      },
      {
        layout: "statement",
        kicker: "Was wir heute entscheiden",
        words: "Ist das der Satz, für den wir stehen wollen?",
        tone: "ink",
      },
    ],
  },
  start: ({ record, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const sections = record ? sectionsOf(record.text) : [];
    const brand = record?.type === "project" ? (record.company?.name ?? "") : "";
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: shorten(
            brand
              ? t(`Markenkonzept für ${brand}`, `Brand concept for ${brand}`)
              : t("Markenkonzept", "Brand concept"),
            50,
          ),
          title: shorten(record?.title || t("Name der Marke", "Name of the brand"), 80),
          lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 160),
          picture: "",
          tone: "ink",
        },
        ...slidesFrom("", sections, language).slice(1, -1),
        {
          layout: "statement",
          kicker: t("Der Kern", "The core"),
          words: t(
            "Wofür steht die Marke, in einem Satz?",
            "What does the brand stand for, in one sentence?",
          ),
          tone: "red",
        },
        {
          layout: "columns",
          kicker: t("Werte", "Values"),
          title: t("Woran man uns erkennt", "How people recognise us"),
          columns: [1, 2, 3].map((number) => ({
            title: `${t("Wert", "Value")} ${number}`,
            text: "",
          })),
        },
        {
          layout: "picture",
          kicker: t("Für wen", "For whom"),
          title: t("Wer soll sich angesprochen fühlen?", "Who should feel addressed?"),
          text: "",
          picture: "",
          side: "left",
        },
        {
          layout: "columns",
          kicker: t("Tonfall", "Tone of voice"),
          title: t("Wie wir sprechen", "How we speak"),
          columns: [
            { title: t("So klingt es", "This is us"), text: "" },
            { title: t("So nicht", "This is not"), text: "" },
          ],
        },
        {
          layout: "full",
          picture: "",
          title: t("So sieht es aus", "What it looks like"),
          tone: "blue",
        },
        {
          layout: "points",
          kicker: t("Anwendung", "In use"),
          title: t("Wo man es zuerst sieht", "Where it is seen first"),
          points: [],
          numbered: "dash",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
