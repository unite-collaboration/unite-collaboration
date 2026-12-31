import { Deck, slides, slidesFrom } from "@unite/design";
import { defineTemplate, language, sectionsOf, shorten, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Quarterly review", de: "Quartalsrückblick" },
  description: {
    en: "Looks back on three months: what was reached, what was not, what was learned and what is next.",
    de: "Blickt auf drei Monate zurück: was gelungen ist, was nicht, was ihr gelernt habt und was kommt.",
  },
  records: ["project", "goal", "document"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Rückblick",
        title: "Erstes Quartal 2026",
        lead: "Neuer Auftritt am Hafen: wo wir stehen und was im Frühling kommt.",
        picture: "",
        tone: "ink",
      },
      {
        layout: "statement",
        kicker: "In einem Satz",
        words: "Die Gespräche sind geführt, der Umbau beginnt zwei Wochen später.",
        tone: "ochre",
      },
      {
        layout: "numbers",
        kicker: "Stand Ende März",
        title: "Wo wir stehen",
        numbers: [
          { value: "24", label: "Gespräche geführt, wie geplant" },
          { value: "18 %", label: "kommen ein zweites Mal, Ziel sind 30 %" },
          { value: "2", label: "Wochen später als gedacht" },
          { value: "61 %", label: "vom Budget verwendet" },
        ],
        source: "",
      },
      {
        layout: "chart",
        kicker: "Das Ziel",
        title: "Menschen, die ein zweites Mal kommen",
        kind: "curve",
        unit: "%",
        values: ["Okt", "Nov", "Dez", "Jän", "Feb", "Mär"].map((label, index) => ({
          label,
          value: [11, 12, 15, 14, 16, 18][index] ?? 0,
        })),
        source: "Zählung im Laden, jeweils am Monatsende",
      },
      {
        layout: "points",
        kicker: "Gelungen",
        title: "Darauf sind wir stolz",
        points: [
          "Alle 24 Gespräche in vier Wochen geführt",
          "Öffnungszeiten stehen an Tür, Website und Telefon gleich",
          "Das Team hat die Fragen selbst gestellt",
        ],
        numbered: "dash",
      },
      {
        layout: "points",
        kicker: "Nicht gelungen",
        title: "Das haben wir unterschätzt",
        points: [
          "Der Entwurf für die Tafel hat drei Runden gebraucht statt einer",
          "Die Website findet weiterhin kaum jemand",
        ],
        numbered: "dash",
      },
      {
        layout: "quote",
        words: "Wir hätten das Team schon beim ersten Entwurf an den Tisch holen sollen.",
        name: "Jonas Falk, was wir daraus lernen",
        picture: "",
        tone: "red",
      },
      { layout: "chapter", number: "Q2", title: "Was als Nächstes kommt", tone: "green" },
      {
        layout: "columns",
        kicker: "April bis Juni",
        title: "Ein Schritt pro Monat",
        columns: [
          { title: "April", text: "Tafel am Eingang drucken und montieren" },
          { title: "Mai", text: "Beratungstisch am Fenster, vier Wochen Probe" },
          { title: "Juni", text: "Noch einmal fragen und mit März vergleichen" },
        ],
      },
      {
        layout: "points",
        kicker: "Heute zu entscheiden",
        title: "Zwei Fragen an die Runde",
        points: [
          "Öffnen wir ab Mai am Samstag eine Stunde länger?",
          "Wer betreut den Beratungstisch in den ersten vier Wochen?",
        ],
        numbered: "number",
      },
    ],
  },
  start: ({ record, today, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const quarter = Math.ceil(Number(today.slice(5, 7)) / 3);
    const period = t(
      `${quarter}. Quartal ${today.slice(0, 4)}`,
      `Q${quarter} ${today.slice(0, 4)}`,
    );
    const tasks = record?.tasks ?? [];
    const named = (isDone: boolean) =>
      tasks
        .filter((task) => task.isDone === isDone)
        .slice(0, 6)
        .map(({ title }) => shorten(title, 170));
    const summary = String(record?.fields.summary ?? "");
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: `${t("Rückblick", "Review")}, ${period}`,
          title: shorten(record?.title || period, 80),
          lead: shorten(String(record?.fields.measuredBy ?? ""), 160),
          picture: "",
          tone: "ink",
        },
        {
          layout: "statement",
          kicker: t("In einem Satz", "In one sentence"),
          words: shorten(summary, 170) || t("Wie war das Quartal?", "How was the quarter?"),
          tone: "ochre",
        },
        {
          layout: "numbers",
          kicker: period,
          title: t("Wo wir stehen", "Where we stand"),
          numbers: tasks.length
            ? [
                {
                  value: String(tasks.filter(({ isDone }) => isDone).length),
                  label: t("Aufgaben erledigt", "tasks done"),
                },
                {
                  value: String(tasks.filter(({ isDone }) => !isDone).length),
                  label: t("Aufgaben offen", "tasks open"),
                },
              ]
            : [
                { value: "–", label: t("geplant", "planned") },
                { value: "–", label: t("erreicht", "reached") },
              ],
          source: "",
        },
        {
          layout: "points",
          kicker: t("Gelungen", "Went well"),
          title: t("Darauf sind wir stolz", "What we are proud of"),
          points: named(true),
          numbered: "dash",
        },
        {
          layout: "points",
          kicker: t("Nicht gelungen", "Did not go well"),
          title: t("Was haben wir unterschätzt?", "What did we underestimate?"),
          points: [],
          numbered: "dash",
        },
        ...slidesFrom("", record ? sectionsOf(record.text) : [], language).slice(1, -1),
        {
          layout: "chapter",
          number: `Q${(quarter % 4) + 1}`,
          title: t("Was als Nächstes kommt", "What comes next"),
          tone: "green",
        },
        {
          layout: "points",
          kicker: t("Nächste Schritte", "Next steps"),
          title: t("Was wir uns vornehmen", "What we set out to do"),
          points: named(false),
          numbered: "number",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
