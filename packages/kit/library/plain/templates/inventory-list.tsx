import { Blank, Columns, Sheet, Stats, Status, Table } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  money,
  number,
  useAsset,
  z,
} from "@unite/kit";

const thing = group(
  { en: "Thing", de: "Gegenstand" },
  {
    number: line({ en: "Number", de: "Nummer" }, { max: 12 }),
    title: line({ en: "What", de: "Was" }, { max: 90 }),
    count: number({ en: "How many", de: "Anzahl" }, { min: 0, max: 100_000 }),
    place: line({ en: "Where, or with whom", de: "Wo oder bei wem" }, { max: 50 }),
    boughtOn: day({ en: "Bought on", de: "Gekauft am" }),
    value: money({ en: "Value of one", de: "Wert pro Stück" }),
    state: choice(
      { en: "Condition", de: "Zustand" },
      {
        good: { en: "Good", de: "Gut" },
        used: { en: "Worn", de: "Abgenutzt" },
        broken: { en: "Broken", de: "Kaputt" },
        gone: { en: "Missing", de: "Fehlt" },
      },
    ),
  },
);
const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 60 }),
  day: day({ en: "Counted on", de: "Gezählt am" }),
  person: line({ en: "Counted by", de: "Gezählt von" }, { max: 60 }),
  things: list({ en: "Things", de: "Gegenstände" }, thing, { max: 200 }),
});

type Thing = z.output<typeof thing>;
const sample = (
  number: string,
  title: string,
  count: number,
  place: string,
  boughtOn: string,
  value: number,
  state: Thing["state"],
): Thing => ({ number, title, count, place, boughtOn, value, state });

export default defineTemplate({
  name: { en: "Inventory", de: "Inventarliste" },
  description: {
    en: "What belongs to the company, where it is, what condition it is in and what it is worth.",
    de: "Was der Firma gehört, wo es ist, in welchem Zustand und was es wert ist.",
  },
  records: [],
  config,
  example: {
    language: "de",
    title: "Inventar Büro Lindengasse",
    day: "2026-01-08",
    person: "Jonas Falk",
    things: [
      sample("N-001", "Notebook 14 Zoll", 3, "im Team", "2024-02-12", 98_000, "good"),
      sample("N-002", "Aufnahmegerät", 2, "Kasten 1", "2023-05-03", 24_000, "good"),
      sample("N-003", "Beamer", 1, "Besprechungsraum", "2019-10-21", 15_000, "used"),
      sample("N-004", "Moderationskoffer", 1, "Kasten 2", "2022-03-15", 9_000, "good"),
      sample("N-005", "Sessel, stapelbar", 12, "Besprechungsraum", "2021-09-01", 4_500, "good"),
      sample("N-006", "Stehlampe", 1, "Eingang", "2021-09-01", 6_000, "broken"),
      sample("N-007", "Stativ", 1, "zuletzt in Linz", "2023-05-03", 5_900, "gone"),
    ],
  },
  start: ({ language, today }) => ({
    language,
    title: language === "de" ? "Inventar" : "Inventory",
    day: today,
  }),
  component: ({ config }) => <Inventory {...config} />,
});

function Inventory({ title, person, things, ...props }: z.output<typeof config>) {
  const { t, day, money, number } = useAsset();
  const states = {
    good: <Status tone="good">{t("Gut", "Good")}</Status>,
    used: <Status tone="waiting">{t("Abgenutzt", "Worn")}</Status>,
    broken: <Status tone="bad">{t("Kaputt", "Broken")}</Status>,
    gone: <Status tone="idle">{t("Fehlt", "Missing")}</Status>,
  };
  const there = things.filter(({ state }) => state !== "gone");
  const count = there.reduce((sum, thing) => sum + thing.count, 0);
  const value = Math.round(there.reduce((sum, thing) => sum + thing.count * thing.value, 0));
  const attention = things.filter(({ state }) => state === "broken" || state === "gone").length;
  return (
    <Sheet
      orientation="landscape"
      title={title}
      lead={[props.day && day(props.day, "long"), person].filter(Boolean).join(" · ")}
    >
      {things.length > 0 && (
        <Stats
          items={[
            { value: number(count), label: t("Stück vorhanden", "Pieces there") },
            {
              value: money(value),
              label: t("Wert, ohne was fehlt", "Value, without what is missing"),
            },
            {
              value: String(attention),
              label: t("Einträge kaputt oder fehlend", "Entries broken or missing"),
            },
          ]}
        />
      )}
      <Table
        columns={[
          { title: t("Nr.", "No."), width: 56 },
          { title: t("Was", "What"), share: 3 },
          { title: t("Wo oder bei wem", "Where, or with whom"), share: 2 },
          { title: t("Zustand", "Condition"), width: 66 },
          { title: t("Gekauft am", "Bought on"), width: 64 },
          { title: t("Anzahl", "How many"), width: 48, align: "right" },
          { title: t("Wert pro Stück", "Value of one"), width: 78, align: "right" },
          { title: t("Wert", "Value"), width: 82, align: "right" },
        ]}
        rows={things.map((thing) => [
          thing.number,
          `**${thing.title}**`,
          thing.place,
          states[thing.state],
          thing.boughtOn && day(thing.boughtOn),
          number(thing.count),
          money(thing.value),
          thing.state === "gone" ? "–" : money(Math.round(thing.count * thing.value)),
        ])}
      />
      <Box together style={{ marginTop: 14 }}>
        <Columns gap={24}>
          <Blank label={t("Gezählt von", "Counted by")} value={person} />
          <Blank label={t("Geprüft von", "Checked by")} />
          <Blank label={t("Datum, Unterschrift", "Date, signature")} />
        </Columns>
      </Box>
    </Sheet>
  );
}
