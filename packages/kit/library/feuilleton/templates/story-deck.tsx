import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Story deck", de: "Story-Deck" },
  description: {
    en: "Slides that tell what a document or a meeting is about, one thought on each.",
    de: "Folien, die erzählen, worum es in einem Dokument oder Meeting geht, mit einem Gedanken pro Folie.",
  },
  records: ["document", "meeting", "project"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Befragung 2026",
        title: "Was Menschen am Hafen suchen",
        lead: "24 Gespräche in vier Wochen, und was wir daraus machen.",
        picture: "",
        tone: "red",
      },
      { layout: "chapter", number: "1", title: "Was wir gehört haben", tone: "blue" },
      {
        layout: "statement",
        kicker: "Der wichtigste Satz",
        words: "Sie kommen wegen der Menschen, nicht wegen der Preise.",
        tone: "ochre",
      },
      {
        layout: "numbers",
        kicker: "In Zahlen",
        title: "Der Laden zieht, die Website nicht",
        numbers: [
          { value: "71 %", label: "kommen direkt in den Laden" },
          { value: "3×", label: "so oft wieder nach einer Beratung" },
          { value: "9 %", label: "rufen vorher an" },
        ],
        source: "24 Interviews, März 2026",
      },
      {
        layout: "chart",
        kicker: "Besuche",
        title: "Woher die Leute kommen",
        kind: "bars",
        unit: "%",
        values: [
          { label: "Laden", value: 71 },
          { label: "Website", value: 20 },
          { label: "Telefon", value: 9 },
        ],
        source: "Eigene Zählung",
      },
      {
        layout: "chart",
        kicker: "Entwicklung",
        title: "Samstage sind im Kommen",
        kind: "curve",
        unit: "",
        values: ["Okt", "Nov", "Dez", "Jän", "Feb", "Mär"].map((label, index) => ({
          label,
          value: [120, 180, 260, 210, 290, 340][index] ?? 0,
        })),
        source: "Besuche an Samstagen",
      },
      {
        layout: "quote",
        words: "Ich komme, weil man mich hier kennt.",
        name: "Kundin, 58",
        picture: "",
        tone: "green",
      },
      {
        layout: "points",
        kicker: "Was daraus folgt",
        title: "Drei Dinge ändern wir",
        points: [
          "Öffnungszeiten überall gleich anschreiben",
          "Beratung sichtbar machen, im Laden und im Netz",
          "Nach drei Monaten noch einmal fragen",
        ],
        numbered: "number",
      },
      {
        layout: "columns",
        kicker: "",
        title: "Wer was übernimmt",
        columns: [
          { title: "Laden", text: "Neue Tafel am Eingang und ein Platz für Beratung." },
          { title: "Website", text: "Öffnungszeiten ganz oben, Termine mit zwei Klicks." },
          { title: "Team", text: "Jede Woche fünf Fragen an fünf Menschen." },
        ],
      },
      {
        layout: "picture",
        kicker: "Ein Beispiel",
        title: "Der Tisch am Fenster",
        text: "Hier setzen sich Menschen hin, die noch nicht wissen, was sie suchen. Wir stellen zwei Stühle dazu und jemanden, der zuhört.",
        picture: "",
        side: "right",
      },
      {
        layout: "text",
        kicker: "Im Detail",
        title: "Wie wir gefragt haben",
        text: "Wir haben vor Ort gefragt, an verschiedenen Tagen und Uhrzeiten. Jedes Gespräch hat etwa zwanzig Minuten gedauert.\n\nWir haben **nicht** gefragt, was gekauft wurde, sondern warum jemand gekommen ist.",
      },
      {
        layout: "people",
        kicker: "Das Team",
        title: "Wer dabei war",
        people: [
          { name: "Mira Sommer", role: "Leitung", picture: "" },
          { name: "Jonas Falk", role: "Interviews", picture: "" },
          { name: "Aylin Berger", role: "Auswertung", picture: "" },
        ],
      },
      { layout: "full", picture: "", title: "Und jetzt an die Arbeit", tone: "ink" },
      { layout: "statement", kicker: "", words: "Danke.", tone: "red" },
    ],
  },
  start: ({ record, language }) => ({
    language,
    slides: slidesFrom(record?.title ?? "", record ? sectionsOf(record.text) : [], language),
  }),
  component: ({ config }) => <Deck slides={config.slides} />,
});
