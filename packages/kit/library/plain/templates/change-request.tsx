import { Card, Columns, Heading, LINE, P, Sheet, Signatures, Table } from "@unite/design";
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
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  title: line({ en: "What is to change", de: "Was sich ändern soll" }, { max: 100 }),
  number: line({ en: "Number", de: "Nummer" }, { max: 20 }),
  on: day({ en: "Asked on", de: "Beantragt am" }),
  who: line({ en: "Asked by", de: "Beantragt von" }, { max: 60 }),
  before: text({ en: "As agreed so far", de: "Bisher vereinbart" }, { max: 600 }),
  after: text({ en: "New", de: "Neu" }, { max: 600 }),
  reason: text({ en: "Why", de: "Warum" }, { max: 900 }),
  items: list(
    { en: "What it costs", de: "Was es kostet" },
    group(
      { en: "Entry", de: "Position" },
      {
        title: line({ en: "What", de: "Was" }, { max: 120 }),
        amount: money(
          { en: "Amount without tax", de: "Betrag ohne USt" },
          {
            hint: { en: "Below zero if it saves something", de: "Unter null, wenn etwas wegfällt" },
          },
        ),
      },
    ),
    { max: 12 },
  ),
  agreed: money({ en: "Agreed so far, without tax", de: "Bisher vereinbart, ohne USt" }),
  days: number({ en: "Days later", de: "Tage später" }, { min: -1_000, max: 1_000 }),
  risk: text({ en: "If nothing changes", de: "Wenn alles bleibt, wie es ist" }, { max: 400 }),
  state: choice(
    { en: "Decision", de: "Entscheidung" },
    {
      open: { en: "Still open, to tick by hand", de: "Noch offen, zum Ankreuzen" },
      accepted: { en: "Accepted", de: "Angenommen" },
      declined: { en: "Declined", de: "Abgelehnt" },
    },
  ),
});

export default defineTemplate({
  name: { en: "Change request", de: "Änderungsantrag" },
  description: {
    en: "A change to a project that runs: before and after, what it costs, how much later it gets, and a signature.",
    de: "Eine Änderung in einem laufenden Projekt: vorher und nachher, Kosten, Verzug und eine Unterschrift.",
  },
  records: ["project"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    title: "Tafel beidseitig statt einseitig",
    number: "Ä-02",
    on: "2026-05-06",
    who: "Mira Sommer",
    before: "Eine Tafel aus Emaille, einseitig bedruckt und flach an der Wand montiert.",
    after:
      "Dieselbe Tafel, **beidseitig** bedruckt und quer zur Wand montiert, damit man sie von beiden Seiten der Straße lesen kann.",
    reason:
      "Die meisten kommen vom Bahnhof und sehen eine flache Tafel erst, wenn sie schon vorbei sind.",
    items: [
      { title: "Zweite Seite gestalten", amount: 38_000 },
      { title: "Halterung und Druck", amount: 64_500 },
    ],
    agreed: 720_000,
    days: 7,
    risk: "Die Tafel wird wie geplant montiert und ist vom Bahnhof aus nicht zu lesen.",
    state: "open",
  },
  start: ({ language, record, today }) => ({
    language,
    on: today,
    who: (record?.contact?.name ?? "").slice(0, 60),
    agreed: 0,
    days: 0,
    state: "open",
  }),
  component: ({ config }) => <Change {...config} />,
});

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function Change(props: z.output<typeof config>) {
  const {
    title,
    number: name,
    on,
    who,
    before,
    after,
    reason,
    items,
    agreed,
    days,
    risk,
    state,
  } = props;
  const { record, own, t, day, money } = useAsset();
  if (!record) return null;
  const sum = items.reduce((total, { amount }) => total + amount, 0);
  const signed = (amount: number) =>
    amount > 0 ? `+ ${money(amount)}` : amount < 0 ? `– ${money(-amount)}` : money(0);
  const dueOn = String(record.fields.dueOn ?? "");
  const later = Math.abs(Math.round(days));
  const time = !later
    ? t("Bleibt", "Stays")
    : t(
        `${later} ${later === 1 ? "Tag" : "Tage"} ${days > 0 ? "später" : "früher"}`,
        `${later} ${later === 1 ? "day" : "days"} ${days > 0 ? "later" : "earlier"}`,
      );
  const effects = [
    [
      t("Kosten ohne USt", "Cost without tax"),
      signed(sum),
      agreed ? `${money(agreed)} → ${money(agreed + sum)}` : "",
    ],
    [
      t("Fertigstellung", "Completion"),
      time,
      dueOn && days
        ? `${day(dueOn)} → ${day(addDays(dueOn, Math.round(days)))}`
        : dueOn && day(dueOn),
    ],
  ] as const;
  return (
    <Sheet
      kicker={[t("Änderungsantrag", "Change request"), name].filter(Boolean).join(" ")}
      title={title}
      facts={[
        [t("Projekt", "Project"), record.title],
        [t("Beantragt am", "Asked on"), on && day(on, "long")],
        [t("Beantragt von", "Asked by"), who],
      ]}
    >
      <Box together>
        <Columns gap={12}>
          {before && (
            <Card title={t("Bisher vereinbart", "As agreed so far")} tone="idle">
              {before}
            </Card>
          )}
          {after && (
            <Card title={t("Neu", "New")} tone="busy">
              {after}
            </Card>
          )}
        </Columns>
      </Box>
      <Columns gap={24}>
        {(
          [
            [t("Warum", "Why"), reason],
            [t("Wenn alles bleibt, wie es ist", "If nothing changes"), risk],
          ] as const
        ).map(
          ([title, words]) =>
            words && (
              <Box key={title}>
                <Heading level={2}>{title}</Heading>
                <P>{words}</P>
              </Box>
            ),
        )}
      </Columns>
      <Heading>{t("Was das heißt", "What that means")}</Heading>
      <Row
        together
        style={{
          borderTopWidth: 0.6,
          borderBottomWidth: 0.6,
          borderColor: LINE,
          paddingVertical: 11,
          marginBottom: 6,
        }}
      >
        {effects.map(([label, value, note]) => (
          <Box key={label} style={{ flex: 1 }}>
            <Text style={{ fontSize: 8, lineHeight: 1.4 }}>{label}</Text>
            <Text style={{ fontSize: 18, lineHeight: 1.3, fontWeight: 700, letterSpacing: -0.3 }}>
              {value}
            </Text>
            {note && <Text>{note}</Text>}
          </Box>
        ))}
      </Row>
      {items.length > 0 && (
        <Table
          columns={[
            { title: t("Position", "Entry") },
            { title: t("Ohne USt", "Without tax"), width: 100, align: "right" },
          ]}
          rows={items.map(({ title, amount }) => [title, signed(amount)])}
          total={[t("Unterschied", "Difference"), signed(sum)]}
        />
      )}

      <Box together>
        <Heading>{t("Entscheidung", "Decision")}</Heading>
        <Row style={{ gap: 26 }}>
          {(
            [
              ["accepted", t("Angenommen", "Accepted")],
              ["declined", t("Abgelehnt", "Declined")],
            ] as const
          ).map(([key, label]) => (
            <Row key={key} style={{ gap: 7, alignItems: "center" }}>
              <Box
                style={{
                  width: 13,
                  height: 13,
                  borderRadius: 3,
                  borderWidth: 1,
                  borderColor: "#62626c",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {state === key && (
                  <Text style={{ fontSize: 10, lineHeight: 1.1, fontWeight: 700 }}>×</Text>
                )}
              </Box>
              <Text style={{ fontWeight: state === key ? 600 : 400 }}>{label}</Text>
            </Row>
          ))}
        </Row>
        <Signatures
          people={[
            {
              name: record.contact?.name || record.company?.name || t("Auftraggeber", "Customer"),
              role: record.contact?.name ? (record.company?.name ?? "") : "",
            },
            { name: own.name },
          ]}
        />
      </Box>
    </Sheet>
  );
}
