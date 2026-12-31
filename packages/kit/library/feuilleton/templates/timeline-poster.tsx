import {
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  flag,
  formatDay,
  group,
  language,
  line,
  list,
  Row,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const step = group(
  { en: "Step", de: "Schritt" },
  {
    when: line({ en: "When", de: "Wann" }, { max: 14 }),
    title: line({ en: "Title", de: "Titel" }, { max: 40 }),
    text: text({ en: "Text", de: "Text" }, { max: 42 }),
    isDone: flag({ en: "Done", de: "Erledigt" }),
  },
);
type Step = z.output<typeof step>;
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 60 }),
  title: line({ en: "Title", de: "Titel" }, { max: 50 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 110 }),
  steps: list({ en: "Steps", de: "Schritte" }, step, { max: 8 }),
});

export default defineTemplate({
  name: { en: "Timeline poster", de: "Zeitleiste" },
  description: {
    en: "The way of a project on one A3 poster. What is done is filled, what is to come is open.",
    de: "Der Weg eines Projekts auf einem Plakat in A3. Was erledigt ist, ist gefüllt, was kommt, ist offen.",
  },
  records: ["project", "goal"],
  config,
  example: {
    language: "de",
    tone: "blue",
    kicker: "März bis Oktober 2026",
    title: "So wird der Hafen neu",
    lead: "Sieben Schritte, vom ersten Gespräch bis zum Fest. Zwei davon haben wir schon.",
    steps: [
      {
        when: "März",
        title: "Zuhören",
        text: "24 Gespräche im Laden und am Wasser.",
        isDone: true,
      },
      {
        when: "April",
        title: "Ordnen",
        text: "Aus Notizen werden drei klare Fragen.",
        isDone: true,
      },
      {
        when: "Mai",
        title: "Zeichnen",
        text: "Die Tafel und der Platz am Fenster.",
        isDone: false,
      },
      {
        when: "Juni",
        title: "Bauen",
        text: "Ein Tisch, zwei Stühle, besseres Licht.",
        isDone: false,
      },
      { when: "1. Juli", title: "Aufsperren", text: "Samstags jetzt länger offen.", isDone: false },
      {
        when: "September",
        title: "Noch einmal fragen",
        text: "Was ist besser, was fehlt?",
        isDone: false,
      },
      { when: "Oktober", title: "Feiern", text: "Mit allen, die mitgeredet haben.", isDone: false },
    ],
  },
  start: ({ record, language, own }) => {
    const { startsOn, dueOn, targetOn, summary } = record?.fields ?? {};
    const month = (day: unknown) =>
      day ? formatDay(String(day), language, "month", own.country) : "";
    return {
      language,
      tone: "blue",
      kicker: [month(startsOn), month(dueOn ?? targetOn)].filter(Boolean).join(" – "),
      title: shorten(record?.title ?? "", 50),
      lead: shorten(String(summary ?? ""), 110),
      steps: (record?.tasks ?? []).slice(0, 8).map(({ title, dueOn, isDone, assignee }) => ({
        when: dueOn && formatDay(dueOn, language),
        title: shorten(title, 40),
        text: shorten(assignee, 42),
        isDone,
      })),
    };
  },
  component: ({ config: { tone, kicker, title, lead, steps } }) => (
    <Canvas size="A3" tone={tone} padding={0}>
      <Box style={{ height: 1190, paddingHorizontal: 60, paddingTop: 56, paddingBottom: 46 }}>
        <Kicker style={{ fontSize: 18, marginBottom: 10 }}>{kicker}</Kicker>
        <Headline size={sizeFor(title, 92, 26)}>{title}</Headline>
        <Lead size={22} style={{ marginTop: 16, maxWidth: 600 }}>
          {lead}
        </Lead>
        <Box style={{ flex: 1, marginTop: 34, marginBottom: 26 }}>
          {steps.map((step, index) => (
            <Station
              key={String(index)}
              {...step}
              place={index}
              isLast={index === steps.length - 1}
            />
          ))}
        </Box>
        <Legend />
      </Box>
    </Canvas>
  ),
});

function Station({
  when,
  title,
  text: words,
  isDone,
  place,
  isLast,
}: Step & { place: number; isLast: boolean }) {
  const { accent, ink, ground } = useTone();
  const isLeft = place % 2 === 1;
  const align = (left: boolean) => ({ flex: 1, textAlign: left ? "right" : "left" }) as const;
  return (
    <Row style={{ flex: 1, gap: 26, ...(isLeft && { flexDirection: "row-reverse" }) }}>
      <Headline size={34} style={{ ...align(!isLeft), color: isDone ? accent : ink }}>
        {when || " "}
      </Headline>
      <Box style={{ width: 34, alignItems: "center" }}>
        {!isLast && (
          <Box
            style={{ position: "absolute", top: 20, bottom: -20, width: 5, backgroundColor: ink }}
          />
        )}
        <Dot isDone={isDone} size={34} fill={ground} />
      </Box>
      <Box style={{ flex: 1 }}>
        <Headline size={23} style={{ textAlign: isLeft ? "right" : "left", marginTop: 3 }}>
          {title}
        </Headline>
        <Text
          style={{
            textAlign: isLeft ? "right" : "left",
            fontSize: 15,
            lineHeight: 1.3,
            marginTop: 4,
          }}
        >
          {words}
        </Text>
      </Box>
    </Row>
  );
}

function Dot({ isDone, size, fill }: { isDone: boolean; size: number; fill: string }) {
  const { accent, ink } = useTone();
  const color = isDone ? accent : fill;
  const edge = { borderWidth: size / 7, borderColor: isDone ? accent : ink };
  return (
    <Box
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, ...edge }}
    />
  );
}

function Legend() {
  const { t } = useAsset();
  const { ground } = useTone();
  return (
    <Row style={{ alignItems: "center", gap: 9 }}>
      <Box style={{ flex: 1 }}>
        <Brand size={15} height={32} />
      </Box>
      <Dot isDone size={14} fill={ground} />
      <Caption size={13} style={{ marginRight: 12 }}>
        {t("erledigt", "done")}
      </Caption>
      <Dot isDone={false} size={14} fill={ground} />
      <Caption size={13}>{t("kommt noch", "to come")}</Caption>
    </Row>
  );
}
