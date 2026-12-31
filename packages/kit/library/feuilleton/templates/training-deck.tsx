import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Training deck", de: "Schulungs-Deck" },
  description: {
    en: "Slides for a course or a workshop: goals, the matter in small steps, exercises and what to take home.",
    de: "Folien für eine Schulung oder einen Workshop: Ziele, der Stoff in kleinen Schritten, Übungen und was man mitnimmt.",
  },
  records: ["document"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Schulung, ein halber Tag",
        title: "Gute Fragen stellen",
        lead: "Wie aus einem Interview ein Gespräch wird.",
        picture: "",
        tone: "blue",
      },
      {
        layout: "points",
        kicker: "Worum es geht",
        title: "Nach dem Vormittag kannst du",
        points: [
          "offene von geschlossenen Fragen unterscheiden",
          "nachfragen, ohne die Antwort vorzugeben",
          "eine Stille aushalten",
          "aus zwanzig Minuten drei Sätze machen",
        ],
        numbered: "dash",
      },
      {
        layout: "columns",
        kicker: "Ablauf",
        title: "Drei Stunden, zwei Pausen",
        columns: [
          { title: "9 Uhr", text: "Was eine gute Frage ausmacht, mit Beispielen zum Mitraten" },
          { title: "10 Uhr", text: "Üben zu zweit, einmal mit und einmal ohne Leitfaden" },
          { title: "11 Uhr", text: "Aufschreiben, was wir gehört haben, und was nicht" },
        ],
      },
      { layout: "chapter", number: "1", title: "Fragen, die öffnen", tone: "ochre" },
      {
        layout: "columns",
        kicker: "Der Unterschied",
        title: "Dieselbe Neugier, zwei Fragen",
        columns: [
          { title: "Geschlossen", text: "„War die Beratung gut?“ Antwort: Ja. Und jetzt?" },
          {
            title: "Offen",
            text: "„Erzähl mir von deinem letzten Besuch.“ Antwort: eine Geschichte.",
          },
        ],
      },
      {
        layout: "statement",
        kicker: "Merksatz",
        words: "Frag nach dem letzten Mal, nicht nach dem Normalfall.",
        tone: "red",
      },
      {
        layout: "points",
        kicker: "Übung, 15 Minuten",
        title: "Zu zweit: der letzte Einkauf",
        points: [
          "Eine Person fragt, die andere erzählt. Nur offene Fragen sind erlaubt.",
          "Nach fünf Minuten wechseln.",
          "Schreibt den Satz auf, der euch überrascht hat.",
        ],
        numbered: "number",
      },
      { layout: "chapter", number: "2", title: "Aushalten, dass nichts kommt", tone: "green" },
      {
        layout: "numbers",
        kicker: "Zum Ausprobieren",
        title: "Bis sieben zählen, dann erst reden",
        numbers: [
          { value: "1 s", label: "warten die meisten, bevor sie weiterfragen" },
          { value: "7 s", label: "braucht es, bis das Eigentliche kommt" },
        ],
        source: "Beobachtung aus unseren Schulungen",
      },
      {
        layout: "text",
        kicker: "Frage in die Runde",
        title: "Wann hat dir zuletzt jemand wirklich zugehört?",
        text: "Denk zwei Minuten allein nach. Woran hast du es gemerkt? Was hat die Person **nicht** getan?",
      },
      {
        layout: "points",
        kicker: "Zum Mitnehmen",
        title: "Drei Sätze für die Hosentasche",
        points: [
          "Erzähl mir vom letzten Mal.",
          "Was ist dann passiert?",
          "Warum war dir das wichtig?",
        ],
        numbered: "number",
      },
      { layout: "statement", kicker: "", words: "Und jetzt: ab in den Laden.", tone: "blue" },
    ],
  },
  start: ({ record, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const sections = record ? sectionsOf(record.text) : [];
    const topics = sections.map(({ title }) => shorten(title, 170)).filter(Boolean);
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: t("Schulung", "Training"),
          title: shorten(record?.title || t("Thema der Schulung", "Topic of the training"), 80),
          lead: "",
          picture: "",
          tone: "blue",
        },
        {
          layout: "points",
          kicker: t("Ziele", "Goals"),
          title: t("Was du danach kannst", "What you can do afterwards"),
          points: [],
          numbered: "dash",
        },
        {
          layout: "points",
          kicker: t("Ablauf", "Agenda"),
          title: t("Was heute kommt", "What today is about"),
          points: topics.slice(0, 6),
          numbered: "number",
        },
        ...slidesFrom("", sections, language).slice(1, -1),
        {
          layout: "points",
          kicker: t("Übung", "Exercise"),
          title: t("Jetzt seid ihr dran", "Now it is your turn"),
          points: [],
          numbered: "number",
        },
        {
          layout: "statement",
          kicker: t("Frage in die Runde", "A question for everybody"),
          words: t("Was ist noch offen?", "What is still open?"),
          tone: "ochre",
        },
        {
          layout: "points",
          kicker: t("Zum Mitnehmen", "To take home"),
          title: t("Drei Sätze, die bleiben", "Three sentences to remember"),
          points: [],
          numbered: "number",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
