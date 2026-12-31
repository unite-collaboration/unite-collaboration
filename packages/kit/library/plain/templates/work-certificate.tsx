import { GREY, P, Points, Sheet } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  language,
  line,
  list,
  mm,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  job: line({ en: "Job", de: "Tätigkeit" }, { max: 80 }),
  from: day({ en: "From", de: "Von" }),
  until: day({ en: "Until", de: "Bis" }),
  bornOn: day({ en: "Born on", de: "Geboren am" }),
  tasks: list({ en: "Tasks", de: "Aufgaben" }, line({ en: "Task", de: "Aufgabe" }, { max: 160 }), {
    max: 12,
  }),
  words: text(
    { en: "In our words", de: "In unseren Worten" },
    {
      max: 1_800,
      hint: {
        en: "Leave it empty for a simple certificate",
        de: "Leer lassen für ein einfaches Zeugnis",
      },
    },
  ),
  day: day({ en: "Date", de: "Datum" }),
  name: line({ en: "Signed by", de: "Unterschrift von" }, { max: 60 }),
  role: line({ en: "Role", de: "Funktion" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Certificate of employment", de: "Dienstzeugnis" },
  description: {
    en: "Confirms how long somebody has worked for you and what they did, with a reference if you like.",
    de: "Bestätigt, wie lange jemand bei Ihnen gearbeitet hat und als was, auf Wunsch mit einer Beurteilung.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    job: "Projektleiterin",
    from: "2022-09-01",
    until: "2026-05-31",
    bornOn: "1991-11-03",
    tasks: [
      "Leitung von Befragungen, vom Leitfaden bis zum Bericht",
      "Führen und Auswerten von Interviews",
      "Planung und Moderation von Workshops mit Kundinnen und Kunden",
      "Einschulung neuer Mitarbeiterinnen und Mitarbeiter",
    ],
    words:
      "Frau Sommer hat ihre Aufgaben **stets selbstständig und zu unserer vollsten Zufriedenheit** erfüllt. Sie hört genau zu, bringt auch schwierige Gespräche zu einem guten Ende und schreibt so, dass jeder es versteht.\n\nIm Team und bei unseren Kundinnen und Kunden war sie gleichermaßen geschätzt. Sie verlässt uns auf eigenen Wunsch. Wir bedauern das sehr, danken ihr für die Zusammenarbeit und wünschen ihr für die Zukunft alles Gute.",
    day: "2026-05-29",
    name: "Aylin Berger",
    role: "Geschäftsführerin",
  },
  start: ({ language, today }) => ({ language, day: today }),
  component: ({ config }) => <Certificate {...config} />,
});

function Certificate(props: z.output<typeof config>) {
  const { job, from, until, bornOn, tasks, words, name, role } = props;
  const { record, own, t, day } = useAsset();
  const person = record?.contact?.name || "………………………………";
  const [first, last] = [from && day(from, "long"), until && day(until, "long")];
  const born = bornOn && day(bornOn, "long");
  const intro = t(
    `${born && `geboren am ${born}, `}war ${first && `vom ${first} `}${last && `bis ${last} `}bei ${own.name}${job && ` als **${job}**`} beschäftigt.`,
    `${born && `born on ${born}, `}was employed by ${own.name}${job && ` as **${job}**`}${first && ` from ${first}`}${last && ` until ${last}`}.`,
  );
  // The same paper has another name in Germany.
  const title = own.country === "DE" ? "Arbeitszeugnis" : "Dienstzeugnis";
  return (
    <Sheet title={t(title, "Certificate of employment")}>
      <Box style={{ maxWidth: mm(140), marginTop: 14 }}>
        <Text
          style={{
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: -0.3,
            lineHeight: 1.4,
            marginBottom: 4,
          }}
        >
          {person}
        </Text>
        <P style={{ fontSize: 11, lineHeight: 1.5, marginBottom: 16 }}>{intro}</P>
        {tasks.some(Boolean) && (
          <Text style={{ marginBottom: 6 }}>
            {t("Die Tätigkeit umfasste vor allem:", "The main tasks were:")}
          </Text>
        )}
        <Points items={tasks} />
        <P style={{ marginTop: 8, marginBottom: 2 }}>{words}</P>
        <Box together style={{ marginTop: 30 }}>
          <Text>
            {[own.address.at(-1)?.replace(/^\d+\s*/, ""), props.day && day(props.day, "long")]
              .filter(Boolean)
              .join(", ")}
          </Text>
          <Box style={{ height: 44 }} />
          <Text style={{ fontWeight: 600 }}>{name || own.name}</Text>
          <Text style={{ color: GREY }}>{[role, name && own.name].filter(Boolean).join(", ")}</Text>
        </Box>
      </Box>
    </Sheet>
  );
}
