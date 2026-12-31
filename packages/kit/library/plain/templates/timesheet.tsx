import { Heading, Meter, P, Sheet, Signatures, Stats, Table } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  number,
  text,
  useAsset,
  z,
} from "@unite/kit";

const entry = group(
  { en: "Entry", de: "Eintrag" },
  {
    day: day({ en: "Day", de: "Tag" }),
    person: line({ en: "Who", de: "Wer" }, { max: 40 }),
    title: line({ en: "What", de: "Was" }, { max: 140 }),
    hours: number({ en: "Hours", de: "Stunden" }, { min: 0, max: 24 }),
  },
);
const config = z.strictObject({
  language: language(),
  period: line({ en: "Period", de: "Zeitraum" }, { max: 40 }),
  entries: list({ en: "Entries", de: "Einträge" }, entry, { max: 200 }),
  budget: number({ en: "Hours agreed", de: "Vereinbarte Stunden" }, { min: 0, max: 100_000 }),
  note: text({ en: "Note", de: "Anmerkung" }, { max: 500 }),
  signed: flag({ en: "Room for signatures", de: "Platz für Unterschriften" }),
});

export default defineTemplate({
  name: { en: "Timesheet", de: "Stundennachweis" },
  description: {
    en: "Who worked on a project when and for how long, added up and ready for the customer to sign.",
    de: "Wer wann wie lange an einem Projekt gearbeitet hat, zusammengezählt und bereit zur Unterschrift durch den Kunden.",
  },
  records: ["project"],
  config,
  example: {
    language: "de",
    period: "März 2026",
    entries: [
      { day: "2026-03-02", person: "Aylin Berger", title: "Auftakt in Linz", hours: 3.5 },
      { day: "2026-03-04", person: "Aylin Berger", title: "Leitfaden überarbeitet", hours: 4 },
      { day: "2026-03-09", person: "Jonas Falk", title: "Sechs Interviews vor Ort", hours: 7.5 },
      { day: "2026-03-10", person: "Jonas Falk", title: "Sieben Interviews vor Ort", hours: 8 },
      { day: "2026-03-11", person: "Aylin Berger", title: "Notizen abgelegt", hours: 2.25 },
      { day: "2026-03-18", person: "Jonas Falk", title: "Elf Interviews am Markt", hours: 8 },
      { day: "2026-03-24", person: "Aylin Berger", title: "Auswertung, erster Teil", hours: 6 },
    ],
    budget: 60,
    note: "",
    signed: true,
  },
  start: ({ language, today }) => ({
    language,
    period: today.slice(0, 7).split("-").reverse().join("/"),
    budget: 0,
  }),
  component: ({ config }) => <Timesheet {...config} />,
});

function Timesheet({ period, entries, budget, note, signed }: z.output<typeof config>) {
  const { record, own, t, day, number } = useAsset();
  const total = entries.reduce((sum, { hours }) => sum + hours, 0);
  const people = new Map<string, number>();
  for (const { person, hours } of entries)
    if (person) people.set(person, (people.get(person) ?? 0) + hours);
  const days = new Set(entries.map((entry) => entry.day).filter(Boolean)).size;
  const left = budget - total;
  return (
    <Sheet
      kicker={[t("Stundennachweis", "Timesheet"), period].filter(Boolean).join(" · ")}
      title={record?.title ?? t("Stundennachweis", "Timesheet")}
      lead={record?.company?.name ?? ""}
    >
      <Stats
        items={[
          { value: number(total), label: t("Stunden", "Hours") },
          { value: String(days), label: days === 1 ? t("Tag", "Day") : t("Tage", "Days") },
          ...(budget > 0
            ? [
                {
                  value: number(Math.abs(left)),
                  label:
                    left < 0
                      ? t("Stunden zu viel", "Hours too many")
                      : t("Stunden übrig", "Hours left"),
                  note: `${t("von", "of")} ${number(budget)}`,
                },
              ]
            : []),
        ]}
      />
      {entries.length > 0 && (
        <Table
          columns={[
            { title: t("Tag", "Day"), width: 60 },
            { title: t("Was", "What") },
            { title: t("Wer", "Who"), width: 110 },
            { title: t("Stunden", "Hours"), width: 50, align: "right" },
          ]}
          rows={entries.map((each) => [
            each.day && day(each.day),
            each.title,
            each.person,
            number(each.hours, 2),
          ])}
          total={["", t("Summe", "Total"), "", number(total, 2)]}
        />
      )}
      {people.size > 1 && (
        <Box together>
          <Heading level={2}>{t("Nach Person", "By person")}</Heading>

          {[...people].map(([person, hours]) => (
            <Meter
              key={person}
              label={person}
              value={total > 0 ? hours / total : 0}
              note={number(hours, 2)}
            />
          ))}
        </Box>
      )}
      <P>{note}</P>
      {signed && (
        <Signatures
          people={[
            { name: own.name },
            { name: record?.company?.name ?? t("Auftraggeber", "Customer") },
          ]}
        />
      )}
    </Sheet>
  );
}
