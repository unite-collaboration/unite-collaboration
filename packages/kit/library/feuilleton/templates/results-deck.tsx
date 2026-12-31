import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, formatDay, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Results deck", de: "Ergebnis-Deck" },
  description: {
    en: "Presents what came out of a study or a project: the answer first, then the findings and what follows.",
    de: "Stellt vor, was bei einer Studie oder einem Projekt herauskam: zuerst die Antwort, dann die Belege und was daraus folgt.",
  },
  records: ["document", "project"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Ergebnisse, Juni 2026",
        title: "Was die Tafel am Eingang gebracht hat",
        lead: "Drei Monate nach dem Umbau haben wir noch einmal gefragt.",
        picture: "",
        tone: "green",
      },
      {
        layout: "statement",
        kicker: "Die kurze Antwort",
        words: "Mehr Menschen kommen ein zweites Mal. Und sie bleiben länger.",
        tone: "paper",
      },
      {
        layout: "numbers",
        kicker: "Vorher und nachher",
        title: "Drei Monate, drei Verschiebungen",
        numbers: [
          { value: "+12", label: "Prozentpunkte mehr zweite Besuche" },
          { value: "17", label: "Minuten bleibt man im Schnitt, vorher elf" },
          { value: "9", label: "Anrufe pro Woche, ob offen ist, vorher 23" },
        ],
        source: "Zählung im Laden, März bis Mai 2026",
      },
      {
        layout: "chart",
        kicker: "Zweite Besuche",
        title: "Seit der Tafel geht es nach oben",
        kind: "curve",
        unit: "%",
        values: ["Dez", "Jän", "Feb", "Mär", "Apr", "Mai"].map((label, index) => ({
          label,
          value: [17, 18, 18, 23, 27, 30][index] ?? 0,
        })),
        source: "Anteil der Kundinnen und Kunden, die im selben Monat wiederkommen",
      },
      { layout: "chapter", number: "1", title: "Woran das liegt", tone: "ochre" },
      {
        layout: "chart",
        kicker: "Warum jemand wiederkommt",
        title: "Beratung schlägt Auswahl",
        kind: "bars",
        unit: "%",
        values: [
          { label: "Beratung", value: 64 },
          { label: "Klare Öffnungszeiten", value: 41 },
          { label: "Auswahl", value: 28 },
          { label: "Preis", value: 12 },
        ],
        source: "24 Gespräche, mehrere Antworten möglich",
      },
      {
        layout: "quote",
        words: "Früher habe ich angerufen, ob offen ist. Jetzt gehe ich einfach hin.",
        name: "Kunde, 34",
        picture: "",
        tone: "blue",
      },
      {
        layout: "columns",
        kicker: "Was nicht geklappt hat",
        title: "Zwei Dinge bleiben offen",
        columns: [
          {
            title: "Die Website",
            text: "Kaum jemand sieht dort nach. Die Zeiten stimmen jetzt, aber das hilft wenig.",
          },
          {
            title: "Der Montag",
            text: "Bleibt ruhig. Weder die Tafel noch der Tisch am Fenster ändern daran etwas.",
          },
        ],
      },
      {
        layout: "points",
        kicker: "Was wir empfehlen",
        title: "Weiter so, und zwei Schritte mehr",
        points: [
          "Samstags eine Stunde länger offen lassen, zum Test bis September",
          "Den Beratungstisch fest einrichten",
          "Montags schließen und die Zeit am Samstag verwenden",
        ],
        numbered: "number",
      },
      { layout: "full", picture: "", title: "Im Herbst fragen wir wieder", tone: "green" },
    ],
  },
  start: ({ record, today, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const sections = record ? sectionsOf(record.text) : [];
    const open = (record?.tasks ?? []).filter(({ isDone }) => !isDone);
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: `${t("Ergebnisse", "Results")}, ${formatDay(today, language, "month")}`,
          title: shorten(record?.title || t("Was herausgekommen ist", "What came out"), 80),
          lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 160),
          picture: "",
          tone: "green",
        },
        {
          layout: "statement",
          kicker: t("Die kurze Antwort", "The short answer"),
          words: t("Was ist das Wichtigste, in einem Satz?", "What matters most, in one sentence?"),
          tone: "paper",
        },
        {
          layout: "numbers",
          kicker: t("Vorher und nachher", "Before and after"),
          title: t("Was sich verändert hat", "What has changed"),
          numbers: [
            { value: "–", label: t("vorher", "before") },
            { value: "–", label: t("nachher", "after") },
          ],
          source: "",
        },
        ...slidesFrom("", sections, language).slice(1, -1),
        {
          layout: "columns",
          kicker: t("Was offen bleibt", "What remains open"),
          title: t("Was wir noch nicht wissen", "What we do not know yet"),
          columns: [
            { title: t("Hat nicht geklappt", "Did not work"), text: "" },
            { title: t("Bleibt unklar", "Is unclear"), text: "" },
          ],
        },
        {
          layout: "points",
          kicker: t("Was daraus folgt", "What follows"),
          title: t("Was wir als Nächstes tun", "What we do next"),
          points: open.slice(0, 6).map(({ title }) => shorten(title, 170)),
          numbered: "number",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
