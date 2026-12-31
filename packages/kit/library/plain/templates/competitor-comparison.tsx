import { Card, Columns, GREY, INK, LINE, Points, Sheet, Small, useColors } from "@unite/design";
import {
  Box,
  Circle,
  choice,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  Path,
  Row,
  Svg,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const cell = group(
  { en: "Value", de: "Angabe" },
  {
    has: choice(
      { en: "How well", de: "Wie gut" },
      {
        full: { en: "Fully", de: "Ganz" },
        half: { en: "Partly", de: "Teilweise" },
        none: { en: "Not at all", de: "Gar nicht" },
        unknown: { en: "Not found", de: "Nicht gefunden" },
      },
    ),
    note: line({ en: "Note", de: "Hinweis" }, { max: 50 }),
  },
);
const entries = (en: string, de: string) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 160 }), { max: 5 });
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 220 }),
  names: list(
    { en: "Who is compared", de: "Wer verglichen wird" },
    group(
      { en: "Provider", de: "Anbieter" },
      {
        name: line({ en: "Name", de: "Name" }, { max: 30 }),
        note: line({ en: "Below", de: "Darunter" }, { max: 40 }),
      },
    ),
    { max: 6, hint: { en: "The first one is yours", de: "Der erste ist der eigene" } },
  ),
  criteria: list(
    { en: "Criteria", de: "Kriterien" },
    group(
      { en: "Criterion", de: "Kriterium" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 60 }),
        cells: list({ en: "Values", de: "Angaben" }, cell, {
          max: 6,
          hint: { en: "In the order of the providers", de: "In der Reihenfolge der Anbieter" },
        }),
      },
    ),
    { max: 30 },
  ),
  better: entries("Where we are ahead", "Wo wir vorne sind"),
  worse: entries("Where others are ahead", "Wo andere vorne sind"),
  sources: text({ en: "Sources", de: "Quellen" }, { max: 400 }),
  on: day({ en: "Checked on", de: "Geprüft am" }),
});

export default defineTemplate({
  name: { en: "Competitor comparison", de: "Wettbewerbsvergleich" },
  description: {
    en: "A table across: what matters on the left, who offers it on top, with notes, conclusions and sources.",
    de: "Eine Tabelle im Querformat: links, was zählt, oben, wer es bietet, mit Hinweisen, Schlüssen und Quellen.",
  },
  records: ["document"],
  config,
  example: {
    language: "de",
    title: "Vier Läden am Hafen im Vergleich",
    lead: "Bei der Beratung sind wir vorne. Bei allem, was vor dem Besuch passiert, sind es andere.",
    names: [
      { name: "Hafen & Söhne", note: "seit 1998" },
      { name: "Kaiblick", note: "zwei Standorte" },
      { name: "Mole 7", note: "nur online und abholen" },
      { name: "Speicher Süd", note: "neu seit 2025" },
    ],
    criteria: [
      {
        title: "Beratung ohne Termin",
        cells: [
          { has: "full", note: "" },
          { has: "half", note: "nur vormittags" },
          { has: "none", note: "" },
          { has: "full", note: "" },
        ],
      },
      {
        title: "Öffnungszeiten überall gleich",
        cells: [
          { has: "none", note: "drei Angaben" },
          { has: "full", note: "" },
          { has: "full", note: "" },
          { has: "half", note: "Samstag fehlt" },
        ],
      },
      {
        title: "Termin im Netz buchen",
        cells: [
          { has: "half", note: "nur per Formular" },
          { has: "full", note: "" },
          { has: "full", note: "" },
          { has: "none", note: "" },
        ],
      },
      {
        title: "Samstags länger offen",
        cells: [
          { has: "none", note: "bis 13 Uhr" },
          { has: "full", note: "bis 18 Uhr" },
          { has: "unknown", note: "" },
          { has: "full", note: "bis 17 Uhr" },
        ],
      },
      {
        title: "Rückgabe ohne Beleg",
        cells: [
          { has: "full", note: "30 Tage" },
          { has: "none", note: "" },
          { has: "half", note: "nur Gutschein" },
          { has: "unknown", note: "" },
        ],
      },
    ],
    better: ["Beratung, die Menschen wiederkommen lässt", "Großzügige Rückgabe"],
    worse: ["Zeiten, auf die man sich verlassen kann", "Buchen, ohne anzurufen"],
    sources: "Eigene Besuche und die Websites der Anbieter.",
    on: "2026-03-20",
  },
  start: ({ language, record, own, today }) => ({
    language,
    title: shorten(record?.title ?? "", 90),
    names: [{ name: shorten(own.name, 30), note: "" }],
    on: today,
  }),
  component: ({ config }) => <Comparison {...config} />,
});

/** A circle that is full, half full or empty, or a dash if nobody knows. */
function Mark({ has }: { has: z.output<typeof cell>["has"] }) {
  const { color } = useColors();
  if (has === "unknown")
    return (
      <Box style={{ width: 11, height: 1.2, marginVertical: 5, backgroundColor: "#9a9aa4" }} />
    );
  return (
    <Svg viewBox="0 0 22 22" width={11} height={11}>
      <Circle
        cx={11}
        cy={11}
        r={9.5}
        fill={has === "full" ? color : "#ffffff"}
        stroke={has === "none" ? "#9a9aa4" : color}
        strokeWidth={1.8}
      />
      {has === "half" && <Path d="M11 1.5A9.5 9.5 0 0 0 11 20.5Z" fill={color} />}
    </Svg>
  );
}

function Comparison({
  title,
  lead,
  names,
  criteria,
  better,
  worse,
  sources,
  on,
}: z.output<typeof config>) {
  const { t, day } = useAsset();
  const { pale, accent } = useColors();
  const legend = [
    ["full", t("Ganz", "Fully")],
    ["half", t("Teilweise", "Partly")],
    ["none", t("Gar nicht", "Not at all")],
    ["unknown", t("Nicht gefunden", "Not found")],
  ] as const;
  const ground = (index: number) => (index ? {} : { backgroundColor: pale });
  return (
    <Sheet
      orientation="landscape"
      kicker={t("Wettbewerbsvergleich", "Competitor comparison")}
      title={title}
      lead={lead}
    >
      {names.length > 0 && (
        <Row fixed style={{ borderBottomWidth: 0.9, borderColor: INK }}>
          <Box style={{ width: "24%" }} />
          {names.map(({ name, note }, index) => (
            <Box
              key={String(index)}
              style={{ flex: 1, paddingVertical: 7, paddingHorizontal: 10, ...ground(index) }}
            >
              <Text style={{ fontWeight: 600, ...(!index && { color: accent }) }}>{name}</Text>
              {note && <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY }}>{note}</Text>}
            </Box>
          ))}
        </Row>
      )}
      {criteria.map(({ title, cells }, at) => (
        <Row key={String(at)} together style={{ borderBottomWidth: 0.6, borderColor: LINE }}>
          <Text style={{ width: "24%", fontWeight: 500, paddingVertical: 8, paddingRight: 10 }}>
            {title}
          </Text>
          {names.map((_, index) => (
            <Row
              key={String(index)}
              style={{
                flex: 1,
                gap: 7,
                alignItems: "center",
                paddingVertical: 8,
                paddingHorizontal: 10,
                ...ground(index),
              }}
            >
              <Mark has={cells[index]?.has ?? "unknown"} />
              <Text style={{ flex: 1, fontSize: 8, lineHeight: 1.35, color: GREY }}>
                {cells[index]?.note ?? ""}
              </Text>
            </Row>
          ))}
        </Row>
      ))}
      {criteria.length > 0 && (
        <Row together style={{ gap: 16, marginTop: 8, marginBottom: 14 }}>
          {legend.map(([has, label]) => (
            <Row key={has} style={{ gap: 5, alignItems: "center" }}>
              <Mark has={has} />
              <Text style={{ fontSize: 8, lineHeight: 1.4, color: GREY }}>{label}</Text>
            </Row>
          ))}
        </Row>
      )}
      <Box together>
        <Columns gap={12}>
          {better.some(Boolean) && (
            <Card title={t("Wo wir vorne sind", "Where we are ahead")} tone="good">
              <Points items={better} />
            </Card>
          )}
          {worse.some(Boolean) && (
            <Card title={t("Wo andere vorne sind", "Where others are ahead")} tone="waiting">
              <Points items={worse} />
            </Card>
          )}
        </Columns>
      </Box>
      <Small>
        {[sources, on && `${t("Geprüft am", "Checked on")} ${day(on)}.`].filter(Boolean).join(" ")}
      </Small>
    </Sheet>
  );
}
