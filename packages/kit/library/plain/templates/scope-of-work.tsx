import { Card, Columns, Heading, Note, P, Points, Sheet, Signatures, Table } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  language,
  line,
  list,
  text,
  useAsset,
  wordsOf,
  z,
} from "@unite/kit";

const entry = line({ en: "Entry", de: "Punkt" }, { max: 100 });
const result = group(
  { en: "Result", de: "Ergebnis" },
  {
    title: line({ en: "What", de: "Was" }, { max: 90 }),
    done: line({ en: "Done when", de: "Fertig, wenn" }, { max: 120 }),
    until: day({ en: "Until", de: "Bis" }),
  },
);
const config = z.strictObject({
  language: language(),
  goal: text({ en: "Goal", de: "Ziel" }, { max: 700 }),
  included: list({ en: "Included", de: "Enthalten" }, entry, { max: 8 }),
  excluded: list({ en: "Not included", de: "Nicht enthalten" }, entry, { max: 8 }),
  results: list({ en: "Results", de: "Ergebnisse" }, result, { max: 20 }),
  ours: list({ en: "What we do", de: "Was wir tun" }, entry, { max: 8 }),
  theirs: list({ en: "What the customer does", de: "Was der Kunde beiträgt" }, entry, { max: 8 }),
  assumptions: text({ en: "Assumptions", de: "Annahmen" }, { max: 700 }),
});

export default defineTemplate({
  name: { en: "Scope of work", de: "Leistungsbeschreibung" },
  description: {
    en: "What is part of the work and what is not, what comes out of it, and who does what.",
    de: "Was zur Arbeit gehört und was nicht, was dabei herauskommt und wer was beiträgt.",
  },
  records: ["proposal", "project"],
  config,
  example: {
    language: "de",
    goal: "Hafen & Söhne weiß bis Mitte April, **warum Menschen am Hafen einkaufen** und was sie abhält.",
    included: [
      "24 Interviews vor Ort, je rund 20 Minuten",
      "Leitfaden, Auswertung und ein Workshop",
    ],
    excluded: ["Umsetzung der Ergebnisse", "Übersetzungen"],
    results: [
      { title: "Leitfaden", done: "von Mira Sommer freigegeben", until: "2026-02-27" },
      { title: "Bericht", done: "höchstens zehn Seiten, mit Empfehlungen", until: "2026-04-07" },
      { title: "Workshop", done: "drei Maßnahmen sind beschlossen", until: "2026-04-10" },
    ],
    ours: ["Gespräche führen und auswerten", "Einmal pro Woche über den Stand berichten"],
    theirs: ["Einen ruhigen Platz im Laden", "Rückmeldung binnen drei Werktagen"],
    assumptions:
      "Der Laden ist im März an mindestens 20 Tagen geöffnet. Alle Gespräche finden auf Deutsch statt.",
  },
  start: ({ record, language }) => ({
    language,
    goal: record?.text.map(wordsOf).find((words) => words.length > 40 && words.length <= 700) ?? "",
    included: (record?.proposal?.groups.flatMap(({ items }) => items) ?? [])
      .map(({ title, description }) => [title, description].filter(Boolean).join(": "))
      .filter((words) => words.length <= 100 && !words.includes("\n"))
      .slice(0, 8),
    results:
      record?.type === "project"
        ? record.tasks
            .slice(0, 20)
            .map(({ title, dueOn }) => ({ title: title.slice(0, 90), done: "", until: dueOn }))
        : [],
  }),
  component: ({ config }) => <Scope {...config} />,
});

function Scope(props: z.output<typeof config>) {
  const { record, own, t, day } = useAsset();
  const { goal, included, excluded, results, ours, theirs, assumptions } = props;
  const customer = record?.company?.name ?? record?.contact?.name ?? t("Auftraggeber", "Customer");
  const table = [
    { title: t("Was", "What"), share: 2 },
    { title: t("Fertig, wenn", "Done when"), share: 3 },
    { title: t("Bis", "Until"), width: 60, align: "right" as const },
  ];
  const pair = (left: string, first: string[], right: string, second: string[], isScope = false) =>
    [...first, ...second].some(Boolean) && (
      <Box together style={{ marginTop: 6 }}>
        <Columns gap={12}>
          {first.some(Boolean) && (
            <Card title={left} {...(isScope && { tone: "good" })}>
              <Points items={first} />
            </Card>
          )}
          {second.some(Boolean) && (
            <Card title={right} {...(isScope && { tone: "idle" })}>
              <Points items={second} />
            </Card>
          )}
        </Columns>
      </Box>
    );
  return (
    <Sheet
      kicker={t("Leistungsbeschreibung", "Scope of work")}
      title={record?.title ?? t("Leistungsbeschreibung", "Scope of work")}
      facts={[
        [t("Auftraggeber", "Customer"), record && customer],
        [t("Auftragnehmer", "Contractor"), own.name],
        [t("Zu Angebot", "For proposal"), record?.proposal?.number],
      ]}
    >
      {goal.trim() && <Note title={t("Ziel", "Goal")}>{goal}</Note>}
      {pair(
        t("Enthalten", "Included"),
        included,
        t("Nicht enthalten", "Not included"),
        excluded,
        true,
      )}
      {results.length > 0 && <Heading>{t("Ergebnisse", "Results")}</Heading>}
      {results.length > 0 && (
        <Table
          columns={table}
          rows={results.map(({ title, done, until }) => [
            `**${title}**`,
            done,
            until && day(until),
          ])}
        />
      )}
      {pair(
        t("Was wir tun", "What we do"),
        ours,
        t("Was Sie beitragen", "What you contribute"),
        theirs,
      )}
      <Box together>
        {assumptions.trim() && <Heading level={2}>{t("Annahmen", "Assumptions")}</Heading>}
        <P>{assumptions}</P>
        <Signatures people={[{ name: customer }, { name: own.name }]} />
      </Box>
    </Sheet>
  );
}
