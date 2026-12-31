import { GREY, Heading, Points, Sheet, SOFT, Table, useColors } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  Inline,
  language,
  line,
  list,
  mix,
  number,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const slot = group(
  { en: "Part", de: "Block" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 100 }),
    how: text({ en: "How it goes", de: "Ablauf" }, { max: 400 }),
    minutes: number({ en: "Minutes", de: "Minuten" }, { min: 0, max: 480 }),
    kind: choice(
      { en: "Kind", de: "Art" },
      {
        input: { en: "Input", de: "Input" },
        talk: { en: "All together", de: "Im Plenum" },
        groups: { en: "In groups", de: "In Gruppen" },
        alone: { en: "Alone", de: "Einzeln" },
        pause: { en: "Break", de: "Pause" },
      },
    ),
    who: line({ en: "Who leads", de: "Wer leitet" }, { max: 50 }),
    material: line({ en: "Material", de: "Material" }, { max: 120 }),
  },
);
const entries = (en: string, de: string, max: number) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 120 }), { max });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  lead: text({ en: "What it is about", de: "Worum es geht" }, { max: 300 }),
  on: day({ en: "Day", de: "Tag" }),
  place: line({ en: "Place", de: "Ort" }, { max: 60 }),
  begins: line(
    { en: "Begins at", de: "Beginn" },
    { max: 5, hint: { en: "Such as 09:00", de: "Etwa 09:00" } },
  ),
  goals: entries("What we have at the end", "Was wir am Ende haben", 6),
  slots: list({ en: "Schedule", de: "Ablauf" }, slot, { max: 30 }),
  material: entries("To bring and prepare", "Mitbringen und vorbereiten", 16),
});

export default defineTemplate({
  name: { en: "Workshop schedule", de: "Workshop-Ablauf" },
  description: {
    en: "A workshop minute by minute: goals, parts with method and material, and a list of what has to be there.",
    de: "Ein Workshop Minute für Minute: Ziele, Blöcke mit Methode und Material, und eine Liste, was da sein muss.",
  },
  records: ["meeting", "document"],
  config,
  example: {
    language: "de",
    title: "Was machen wir aus 24 Gesprächen?",
    lead: "Ein halber Tag, an dem aus Zitaten Entscheidungen werden.",
    on: "2026-04-16",
    place: "Uferstraße 48, Linz",
    begins: "09:00",
    goals: [
      "Ein gemeinsames Bild davon, warum Menschen wiederkommen",
      "Drei Vorhaben, die im Mai beginnen",
      "Für jedes Vorhaben eine Person, die es übernimmt",
    ],
    slots: [
      {
        title: "Ankommen",
        how: "Wo warst du zuletzt Stammgast?",
        minutes: 15,
        kind: "talk",
        who: "Aylin",
        material: "Namensschilder",
      },
      {
        title: "Was wir gehört haben",
        how: "Zehn Zitate, vier Muster. Fragen erst am Schluss.",
        minutes: 30,
        kind: "input",
        who: "Aylin",
        material: "Beamer, Zitate in A5",
      },
      {
        title: "Zitate ordnen",
        how: "Drei Gruppen, jede mit denselben Zitaten. Was gehört zusammen, und wie heißt es?",
        minutes: 45,
        kind: "groups",
        who: "Jonas",
        material: "Pinnwände",
      },
      { title: "Pause", how: "", minutes: 15, kind: "pause", who: "", material: "" },
      {
        title: "Ideen in acht Minuten",
        how: "Acht Felder, acht Ideen, ohne zu reden. Danach wählt jede und jeder eine davon.",
        minutes: 25,
        kind: "alone",
        who: "Jonas",
        material: "A3-Papier, Stifte",
      },
      {
        title: "Entscheiden",
        how: "Vorstellen, Punkte kleben, die ersten drei bekommen einen Namen und ein Datum.",
        minutes: 50,
        kind: "talk",
        who: "Mira",
        material: "Klebepunkte",
      },
    ],
    material: [
      "Pinnwände und Karten in drei Farben",
      "Zitate gedruckt, dreimal",
      "Klebepunkte, fünf pro Person",
      "Beamer und Verlängerungskabel",
    ],
  },
  start: ({ language, record }) => ({
    language,
    title: (record?.title ?? "").slice(0, 90),
    on: String(record?.fields.startsAt ?? record?.fields.on ?? "").slice(0, 10),
    place: String(record?.fields.location ?? "").slice(0, 60),
  }),
  component: ({ config }) => <Workshop {...config} />,
});

const clock = (begins: string, minutes: number) => {
  const [, hour, minute] = /^(\d{1,2}):(\d{2})$/.exec(begins.trim()) ?? [];
  if (!hour) return "";
  const all = Number(hour) * 60 + Number(minute) + minutes;
  return [Math.floor(all / 60) % 24, all % 60]
    .map((each) => String(each).padStart(2, "0"))
    .join(":");
};

function Workshop({
  title,
  lead,
  on,
  place,
  begins,
  goals,
  slots,
  material,
}: z.output<typeof config>) {
  const { t, day } = useAsset();
  const { accent, color } = useColors();
  const total = slots.reduce((sum, { minutes }) => sum + minutes, 0);
  const kinds = {
    input: t("Input", "Input"),
    talk: t("Im Plenum", "All together"),
    groups: t("In Gruppen", "In groups"),
    alone: t("Einzeln", "Alone"),
    pause: t("Pause", "Break"),
  };
  const shades = {
    input: color,
    talk: mix(color, "#ffffff", 0.3),
    groups: mix(color, "#ffffff", 0.55),
    alone: mix(color, "#ffffff", 0.75),
    pause: "#e4e4e8",
  };
  const used = (Object.keys(kinds) as (keyof typeof kinds)[]).filter((kind) =>
    slots.some((each) => each.kind === kind),
  );
  let passed = 0;
  const rows = slots.map(({ title, how, minutes, kind, who, material }) => {
    const at = clock(begins, passed);
    passed += minutes;
    const isPause = kind === "pause";
    return [
      <Box key="at">
        {at && <Text style={{ fontSize: 9, fontWeight: 600 }}>{at}</Text>}
        {minutes > 0 && <Text style={{ fontSize: 8, color: GREY }}>{`${minutes} min`}</Text>}
      </Box>,
      <Box key="what">
        <Text
          style={{ fontSize: 9, fontWeight: isPause ? 400 : 600, ...(isPause && { color: GREY }) }}
        >
          {title || kinds[kind]}
        </Text>
        {how && (
          <Text style={{ fontSize: 8.5, lineHeight: 1.4, marginTop: 1 }}>
            <Inline>{how}</Inline>
          </Text>
        )}
      </Box>,
      <Row key="kind" style={{ alignItems: "center", gap: 5 }}>
        <Box style={{ width: 7, height: 7, borderRadius: 2, backgroundColor: shades[kind] }} />
        <Text style={{ fontSize: 8.5 }}>{kinds[kind]}</Text>
      </Row>,
      who,
      material,
    ];
  });
  return (
    <Sheet
      kicker="Workshop"
      title={title}
      lead={lead}
      facts={[
        [t("Tag", "Day"), on && day(on, "long")],
        [t("Uhrzeit", "Time"), clock(begins, 0) && `${clock(begins, 0)} – ${clock(begins, total)}`],
        [t("Ort", "Place"), place],
      ]}
    >
      {goals.some(Boolean) && (
        <Box
          together
          style={{
            backgroundColor: SOFT,
            borderRadius: 6,
            paddingVertical: 11,
            paddingHorizontal: 14,
          }}
        >
          <Text style={{ fontWeight: 600, color: accent, marginBottom: 5 }}>
            {t("Am Ende haben wir", "At the end we have")}
          </Text>
          <Points items={goals} />
        </Box>
      )}
      {slots.length > 0 && <Heading>{t("Ablauf", "Schedule")}</Heading>}
      {total > 0 && (
        <Row together style={{ gap: 2, height: 9, marginTop: 2, marginBottom: 7 }}>
          {slots
            .filter(({ minutes }) => minutes)
            .map(({ minutes, kind }, index) => (
              <Box
                key={String(index)}
                style={{ flex: minutes, borderRadius: 2, backgroundColor: shades[kind] }}
              />
            ))}
        </Row>
      )}
      {slots.length > 0 && (
        <Table
          columns={[
            { title: t("Zeit", "Time"), width: 40 },
            { title: t("Was", "What") },
            { title: used.length ? t("Form", "Form") : "", width: 70 },
            { title: t("Leitung", "Leads"), width: 52 },
            { title: t("Material", "Material"), width: 84 },
          ]}
          rows={rows}
        />
      )}
      {material.some(Boolean) && (
        <Box>
          <Heading>{t("Mitbringen und vorbereiten", "Bring and prepare")}</Heading>
          <Row style={{ gap: 20 }}>
            {[0, 1].map((side) => (
              <Box key={side} style={{ flex: 1 }}>
                <Points kind="check" items={material.filter((_, index) => index % 2 === side)} />
              </Box>
            ))}
          </Row>
        </Box>
      )}
    </Sheet>
  );
}
