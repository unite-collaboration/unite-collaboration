import { Brand, GREY, INK, Points, useColors } from "@unite/design";
import {
  Box,
  Circle,
  day,
  defineTemplate,
  language,
  line,
  list,
  mm,
  Page,
  Path,
  Row,
  Svg,
  Text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  people: list(
    { en: "Who took part", de: "Wer teilgenommen hat" },
    line({ en: "Name", de: "Name" }, { max: 40 }),
    { max: 60, hint: { en: "One page for each", de: "Für jede Person eine Seite" } },
  ),
  title: line({ en: "In what", de: "Woran" }, { max: 60 }),
  from: day({ en: "From", de: "Von" }),
  until: day({ en: "Until", de: "Bis" }),
  place: line({ en: "Place", de: "Ort" }, { max: 40 }),
  length: line({ en: "How long", de: "Umfang" }, { max: 40 }),
  topics: list(
    { en: "What it was about", de: "Inhalte" },
    line({ en: "Topic", de: "Inhalt" }, { max: 60 }),
    { max: 5 },
  ),
  signer: line({ en: "Signed by", de: "Unterschrift von" }, { max: 40 }),
  role: line({ en: "Role", de: "Funktion" }, { max: 40 }),
});

export default defineTemplate({
  name: { en: "Confirmation of participation", de: "Teilnahmebestätigung" },
  description: {
    en: "A certificate for everybody who took part in a workshop or a course, one page each.",
    de: "Eine Urkunde für alle, die an einem Workshop oder Kurs teilgenommen haben, je eine Seite.",
  },
  records: ["contact", "meeting"],
  config,
  example: {
    language: "de",
    people: ["Mira Sommer"],
    title: "Workshop „Zuhören, bevor man fragt“",
    from: "2026-04-09",
    until: "2026-04-10",
    place: "Linz",
    length: "12 Einheiten zu 45 Minuten",
    topics: [
      "Offene Fragen stellen und Pausen aushalten",
      "Einen Leitfaden schreiben und ausprobieren",
      "Aussagen ordnen, ohne sie zu deuten",
    ],
    signer: "Aylin Berger",
    role: "Leitung des Workshops",
  },
  start: ({ record, language, today }) => {
    const isMeeting = record?.type === "meeting";
    const people = isMeeting
      ? record.people.map(({ name }) => name)
      : [record?.contact?.name ?? ""];
    return {
      language,
      people: people
        .filter(Boolean)
        .slice(0, 60)
        .map((name) => name.slice(0, 40)),
      title: isMeeting ? record.title.slice(0, 60) : "",
      from: String((isMeeting && (record.fields.startsAt ?? record.fields.on)) || today).slice(
        0,
        10,
      ),
      place: isMeeting ? String(record.fields.location ?? "").slice(0, 40) : "",
    };
  },
  component: ({ config }) =>
    (config.people.length ? config.people : [""]).map((name, index) => (
      <Certificate key={String(index)} {...config} name={name} />
    )),
});

const Seal = () => {
  const { color, on } = useColors();
  return (
    <Svg viewBox="0 0 100 100" width={64} height={64}>
      <Circle cx={50} cy={50} r={48} fill={color} />
      <Circle
        cx={50}
        cy={50}
        r={40}
        fill="none"
        stroke={on}
        strokeWidth={1.5}
        strokeDasharray="2 4"
      />
      <Path
        d="M32 51l13 13 24-28"
        fill="none"
        stroke={on}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

function Certificate(props: z.output<typeof config> & { name: string }) {
  const { name, title, from, until, topics, signer, role } = props;
  const { own, t, day } = useAsset();
  const { color, accent } = useColors();
  const days = [from, until !== from && until]
    .filter((each) => each !== false && each !== "")
    .map((each) => day(String(each), "long"));
  return (
    <Page
      orientation="landscape"
      single
      style={{ color: INK, fontSize: 11, lineHeight: 1.5, padding: mm(18), paddingLeft: mm(34) }}
    >
      <Box
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: mm(12),
          backgroundColor: color,
        }}
      />
      <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
        <Brand />
        <Text style={{ color: GREY }}>{props.place}</Text>
      </Row>
      <Text
        style={{ fontSize: 14, fontWeight: 600, color: accent, lineHeight: 1.3, marginTop: mm(13) }}
      >
        {t("Teilnahmebestätigung", "Confirmation of participation")}
      </Text>
      <Text
        style={{
          fontSize: 36,
          fontWeight: 700,
          letterSpacing: -1.2,
          lineHeight: 1.15,
          marginTop: 8,
        }}
      >
        {name || "………………………"}
      </Text>
      <Text style={{ color: GREY, marginTop: 12 }}>{t("hat teilgenommen an", "took part in")}</Text>
      <Text
        style={{
          fontSize: 20,
          fontWeight: 600,
          letterSpacing: -0.3,
          lineHeight: 1.25,
          marginTop: 3,
        }}
      >
        {title}
      </Text>
      <Text style={{ marginTop: 6, marginBottom: 16 }}>
        {[days.join(" – "), props.length].filter(Boolean).join(" · ")}
      </Text>
      <Points items={topics} />
      <Row style={{ marginTop: "auto", justifyContent: "space-between", alignItems: "flex-end" }}>
        <Box style={{ width: mm(80) }}>
          <Box style={{ height: 34, borderBottomWidth: 0.7, borderColor: INK, marginBottom: 5 }} />
          <Text style={{ fontWeight: 600 }}>{signer || own.name}</Text>
          <Text style={{ fontSize: 9.5, color: GREY }}>
            {[role, signer && own.name].filter(Boolean).join(", ")}
          </Text>
        </Box>
        <Seal />
      </Row>
    </Page>
  );
}
