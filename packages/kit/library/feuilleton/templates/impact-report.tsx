import {
  Area,
  Bars,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Numbers,
  Pages,
  Pattern,
  Points,
  PullQuote,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  language,
  line,
  list,
  number,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const step = (en: string, de: string, hint: { en: string; de: string }) =>
  text({ en, de }, { max: 220, hint });

export default defineTemplate({
  name: { en: "Impact report", de: "Wirkungsbericht" },
  description: {
    en: "Shows what a project or a goal has changed: from what was done to what is different now, with numbers and voices.",
    de: "Zeigt, was ein Projekt oder ein Ziel verändert hat: vom Tun bis zur Wirkung, mit Zahlen und Stimmen.",
  },
  records: ["project", "goal"],
  config: z.strictObject({
    language: language(),
    title: line({ en: "Title", de: "Titel" }, { max: 70 }),
    lead: text({ en: "The change in one sentence", de: "Die Wirkung in einem Satz" }, { max: 170 }),
    period: line({ en: "Period", de: "Zeitraum" }, { max: 40 }),
    done: step("What we did", "Was wir getan haben", {
      en: "Work and time",
      de: "Arbeit und Zeit",
    }),
    reached: step("Whom it reached", "Wen es erreicht hat", { en: "People", de: "Menschen" }),
    changed: step("What is different", "Was jetzt anders ist", {
      en: "The effect",
      de: "Die Wirkung",
    }),
    numbers: list(
      { en: "Numbers", de: "Zahlen" },
      group(
        { en: "Number", de: "Zahl" },
        {
          value: line({ en: "Number", de: "Zahl" }, { max: 7 }),
          label: line({ en: "What it is", de: "Was sie sagt" }, { max: 60 }),
        },
      ),
      { max: 6 },
    ),
    chart: line({ en: "Above the chart", de: "Über dem Diagramm" }, { max: 70 }),
    unit: line({ en: "Unit", de: "Einheit" }, { max: 6 }),
    values: list(
      { en: "Values", de: "Werte" },
      group(
        { en: "Value", de: "Wert" },
        {
          label: line({ en: "Name", de: "Name" }, { max: 40 }),
          value: number({ en: "Value", de: "Wert" }, { min: 0 }),
        },
      ),
      { max: 8 },
    ),
    quote: text({ en: "A voice", de: "Eine Stimme" }, { max: 200 }),
    quoted: line({ en: "Who said it", de: "Von wem" }, { max: 60 }),
    learned: list(
      { en: "What we learned", de: "Was wir gelernt haben" },
      text({ en: "Entry", de: "Punkt" }, { max: 180 }),
      { max: 6 },
    ),
    next: text({ en: "What comes next", de: "Wie es weitergeht" }, { max: 400 }),
    method: text({ en: "How it was measured", de: "Wie gemessen wurde" }, { max: 300 }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    title: "Mehr Menschen kommen ein zweites Mal",
    lead: "Seit März kommt fast ein Drittel der Kundschaft im selben Monat wieder. Vorher war es nicht einmal ein Fünftel.",
    period: "März bis Mai 2026",
    done: "24 Gespräche geführt, eine Tafel gebaut, einen Tisch ans Fenster gestellt und zwölf Samstage lang zugehört.",
    reached:
      "Rund 2.600 Menschen, die in diesen drei Monaten im Laden waren. 140 davon saßen mit uns am Tisch.",
    changed:
      "Wer unsicher ist, fragt. Wer gefragt hat, kommt wieder. Und niemand steht mehr vor verschlossener Tür.",
    numbers: [
      { value: "30 %", label: "kommen ein zweites Mal, vorher 18 %" },
      { value: "140", label: "Gespräche am Tisch, geplant waren 60" },
      { value: "9", label: "Anrufe pro Woche, ob offen ist, vorher 23" },
    ],
    chart: "Warum jemand wiederkommt",
    unit: "%",
    values: [
      { label: "Beratung am Tisch", value: 64 },
      { label: "Klare Öffnungszeiten", value: 41 },
      { label: "Auswahl", value: 28 },
      { label: "Preis", value: 12 },
    ],
    quote: "Früher habe ich angerufen, ob offen ist. Jetzt gehe ich einfach hin.",
    quoted: "Kunde, 34",
    learned: [
      "Der Tisch wirkt nur, wenn jemand daran sitzt. An den zwei Tagen ohne Personal blieb er leer.",
      "Die Website hat fast nichts beigetragen. Dort suchen die Leute nicht.",
      "Montags ändert sich nichts, egal was wir tun.",
    ],
    next: "Der Tisch bleibt. Im Herbst fragen wir noch einmal und prüfen, ob die Wirkung anhält, wenn das Neue nicht mehr neu ist.",
    method:
      "Zählung an der Kasse, jeweils vier Wochen vor und nach dem Umbau. 24 Interviews im März, 20 im Mai. Andere Einflüsse, etwa das Wetter, haben wir nicht herausgerechnet.",
    tone: "green",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const finished = (record?.tasks ?? []).filter(({ isDone }) => isDone);
    return {
      language,
      title: shorten(record?.title ?? "", 70),
      lead: shorten(String(record?.fields.summary ?? ""), 170),
      done: shorten(finished.map(({ title }) => `${title}.`).join(" "), 220),
      quote: shorten(sections.flatMap(({ quotes }) => quotes)[0] ?? "", 200),
      learned: (sections.find(({ points }) => points.length)?.points ?? [])
        .slice(0, 6)
        .map((point) => shorten(point, 180)),
      method: shorten(String(record?.fields.measuredBy ?? ""), 300),
      tone: "green",
    };
  },
  component: ({ config }) => {
    const { t } = useAsset();
    const { title, period, numbers, values, quote, learned, next, method, tone } = config;
    const steps = [
      [t("Was wir getan haben", "What we did"), config.done],
      [t("Wen es erreicht hat", "Whom it reached"), config.reached],
      [t("Was jetzt anders ist", "What is different now"), config.changed],
    ].filter(([, words]) => words) as [string, string][];
    const more = numbers.length || values.length || quote || learned.length || next || method;
    return (
      <>
        <Canvas tone={tone} padding={42}>
          <Row style={{ justifyContent: "space-between", marginBottom: 34 }}>
            <Brand size={12} />
            <Caption size={9}>
              {[t("Wirkungsbericht", "Impact report"), period].filter(Boolean).join(", ")}
            </Caption>
          </Row>
          <Headline size={sizeFor(title, 62, 38)}>{title}</Headline>
          <Lead size={18} style={{ marginTop: 18, maxWidth: 440 }}>
            {config.lead}
          </Lead>
          <Box style={{ flex: 1, justifyContent: "flex-end" }}>
            {steps.length ? (
              steps.map(([label, words], index) => (
                <Step key={label} number={index + 1} label={label} words={words} />
              ))
            ) : (
              <Pattern seed={title} columns={8} rows={5} style={{ height: 319 }} />
            )}
          </Box>
        </Canvas>
        {more ? (
          <Pages running={title}>
            {numbers.length > 0 && (
              <Box style={{ marginBottom: 26 }}>
                <Numbers
                  items={numbers}
                  size={numbers.some(({ value }) => value.length > 4) ? 29 : 56}
                />
              </Box>
            )}
            {values.length > 0 && (
              <Box together style={{ marginBottom: 14 }}>
                <Headline size="s" style={{ marginBottom: 14 }}>
                  {config.chart}
                </Headline>
                <Bars items={values} unit={config.unit} size={10} />
              </Box>
            )}
            <PullQuote words={quote} name={config.quoted} size={23} />
            {learned.some(Boolean) && (
              <Box style={{ marginTop: 10 }}>
                <Headline size="s" style={{ marginBottom: 10 }}>
                  {t("Was wir gelernt haben", "What we learned")}
                </Headline>
                <Points items={learned} />
              </Box>
            )}
            {next && (
              <Area tone={tone} together style={{ marginTop: 18, padding: 16 }}>
                <Kicker>{t("Wie es weitergeht", "What comes next")}</Kicker>
                <Body size={12}>{next}</Body>
              </Area>
            )}
            <Caption style={{ marginTop: 14 }}>
              {method && `**${t("Wie wir gemessen haben", "How we measured")}** ${method}`}
            </Caption>
          </Pages>
        ) : null}
      </>
    );
  },
});

function Step({ number: at, label, words }: { number: number; label: string; words: string }) {
  const { accent, muted } = useTone();
  return (
    <Row
      style={{ gap: 18, borderTopWidth: 1, borderColor: muted, paddingTop: 12, paddingBottom: 18 }}
    >
      <Headline size={58} style={{ width: 50, color: accent }}>
        {String(at)}
      </Headline>
      <Box style={{ flex: 1 }}>
        <Headline size={19}>{label}</Headline>
        <Text style={{ fontSize: 12, lineHeight: 1.42, marginTop: 5 }}>{words}</Text>
      </Box>
    </Row>
  );
}
