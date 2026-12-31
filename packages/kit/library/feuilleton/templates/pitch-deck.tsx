import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Pitch deck", de: "Pitch-Deck" },
  description: {
    en: "Ten slides that win somebody over for an idea: problem, solution, market, numbers, team and what you ask for.",
    de: "Zehn Folien, die jemanden für eine Idee gewinnen: Problem, Lösung, Markt, Zahlen, Team und was ihr braucht.",
  },
  records: ["document", "idea"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Bonfrage",
        title: "Eine Frage auf jedem Kassenbon",
        lead: "Wie kleine Läden erfahren, was ihre Kundschaft denkt. Ohne App, ohne Fragebogen.",
        picture: "",
        tone: "ochre",
      },
      {
        layout: "statement",
        kicker: "Das Problem",
        words:
          "Kleine Läden wissen, was sie verkaufen. Aber nicht, warum jemand nicht wiederkommt.",
        tone: "ink",
      },
      {
        layout: "numbers",
        kicker: "Wie es heute ist",
        title: "Gefragt wird selten, und dann zu viel",
        numbers: [
          { value: "4 %", label: "füllen einen Fragebogen bis zum Ende aus" },
          { value: "31", label: "Fragen stehen im Schnitt darauf" },
          { value: "0", label: "so viele davon beantwortet, wer es eilig hat" },
        ],
        source: "Eigene Erhebung in 40 Läden, Winter 2025",
      },
      {
        layout: "picture",
        kicker: "Die Lösung",
        title: "Ein Bon, eine Frage, ein Daumen",
        text: "Unten auf dem Bon steht jede Woche eine andere Frage. Wer mag, hält das Handy auf den Code und antwortet mit einem Tippen. Am Montag liegt das Ergebnis im Laden.",
        picture: "",
        side: "right",
      },
      {
        layout: "columns",
        kicker: "So funktioniert es",
        title: "In zehn Minuten eingerichtet",
        columns: [
          {
            title: "Verbinden",
            text: "Die Kasse druckt die Frage mit. Neue Geräte braucht niemand.",
          },
          { title: "Fragen", text: "Aus 200 geprüften Fragen wählen, oder eine eigene schreiben." },
          {
            title: "Handeln",
            text: "Jeden Montag ein Blatt: was gesagt wurde und was zu tun ist.",
          },
        ],
      },
      {
        layout: "chart",
        kicker: "Erste Ergebnisse",
        title: "Antworten pro Woche im Testbetrieb",
        kind: "curve",
        unit: "",
        values: ["Okt", "Nov", "Dez", "Jän", "Feb", "Mär"].map((label, index) => ({
          label,
          value: [90, 210, 480, 620, 890, 1240][index] ?? 0,
        })),
        source: "12 Läden in Wien und Linz",
      },
      {
        layout: "quote",
        words: "Nach drei Wochen wussten wir: Es liegt nicht am Preis. Es liegt an der Tür.",
        name: "Mira Sommer, Hafen & Söhne",
        picture: "",
        tone: "red",
      },
      {
        layout: "chart",
        kicker: "Der Markt",
        title: "Wer eine Frage auf dem Bon brauchen kann",
        kind: "bars",
        unit: "",
        values: [
          { label: "Einzelhandel", value: 38_000 },
          { label: "Gastronomie", value: 29_000 },
          { label: "Handwerk mit Laden", value: 11_000 },
        ],
        source: "Betriebe mit weniger als 20 Beschäftigten, eigene Schätzung",
      },
      {
        layout: "people",
        kicker: "Das Team",
        title: "Wer dahintersteht",
        people: [
          { name: "Aylin Berger", role: "Forschung und Fragen", picture: "" },
          { name: "Jonas Falk", role: "Produkt und Technik", picture: "" },
          { name: "Mira Sommer", role: "Beirat, Handel", picture: "" },
        ],
      },
      {
        layout: "numbers",
        kicker: "Was wir suchen",
        title: "400.000 Euro bis zum ersten Gewinn",
        numbers: [
          { value: "18", label: "Monate Entwicklung und Vertrieb" },
          { value: "900", label: "Läden bis Ende 2027" },
          { value: "19 €", label: "pro Laden und Monat" },
        ],
        source: "",
      },
      { layout: "statement", kicker: "", words: "Welche Frage würdet ihr stellen?", tone: "ochre" },
    ],
  },
  start: ({ record, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const sections = record ? sectionsOf(record.text) : [];
    const need = String(record?.fields.need ?? "");
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: "Pitch",
          title: shorten(record?.title || t("Name der Idee", "Name of the idea"), 80),
          lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 160),
          picture: "",
          tone: "ochre",
        },
        {
          layout: "statement",
          kicker: t("Das Problem", "The problem"),
          words: shorten(need, 170) || t("Wen plagt was, und wie oft?", "Who suffers from what?"),
          tone: "ink",
        },
        ...slidesFrom(record?.title ?? "", sections, language).slice(1, -1),
        {
          layout: "picture",
          kicker: t("Die Lösung", "The solution"),
          title: t("Was wird damit leichter?", "What gets easier with it?"),
          text: "",
          picture: "",
          side: "right",
        },
        {
          layout: "numbers",
          kicker: t("Der Markt", "The market"),
          title: t("Für wie viele ist das wichtig?", "How many does it matter to?"),
          numbers: [
            { value: "–", label: t("könnten es brauchen", "could use it") },
            { value: "–", label: t("erreichen wir zuerst", "we reach first") },
            { value: "–", label: t("zahlen sie heute dafür", "is what they pay today") },
          ],
          source: "",
        },
        {
          layout: "points",
          kicker: t("Der Unterschied", "The difference"),
          title: t("Warum gerade wir, und warum jetzt?", "Why us, and why now?"),
          points: [],
          numbered: "number",
        },
        {
          layout: "people",
          kicker: t("Das Team", "The team"),
          title: t("Wer dahintersteht", "Who is behind it"),
          people: [{ name: "Name", role: t("Aufgabe", "Role"), picture: "" }],
        },
        {
          layout: "statement",
          kicker: t("Was wir suchen", "What we ask for"),
          words: t("Wie viel, wofür, und bis wann?", "How much, what for, and until when?"),
          tone: "red",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
