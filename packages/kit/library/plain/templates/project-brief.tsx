import { LINE, P, Points, Sheet, useColors } from "@unite/design";
import {
  Box,
  defineTemplate,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";
import type { ReactNode } from "react";

const entries = (en: string, de: string, max = 10) =>
  list({ en, de }, text({ en: "Entry", de: "Punkt" }, { max: 200 }), { max });
const words = (en: string, de: string, max = 1_200) => text({ en, de }, { max });
const config = z.strictObject({
  language: language(),
  lead: words("In one sentence", "In einem Satz", 240),
  background: words("Why now", "Warum gerade jetzt"),
  problem: words("The problem", "Das Problem"),
  audience: words("For whom", "Für wen"),
  goals: entries("Goals", "Ziele"),
  included: entries("Part of it", "Gehört dazu"),
  excluded: entries("Not part of it", "Gehört nicht dazu"),
  results: entries("What we deliver", "Was wir abliefern"),
  success: entries("How we know that it worked", "Woran wir den Erfolg erkennen"),
  budget: line({ en: "Budget", de: "Budget" }, { max: 80 }),
});

export default defineTemplate({
  name: { en: "Project brief", de: "Projektsteckbrief" },
  description: {
    en: "What a project is for, for whom, what is part of it and what is not. Before anybody starts.",
    de: "Wozu ein Projekt da ist, für wen, was dazugehört und was nicht. Bevor jemand anfängt.",
  },
  records: ["project"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    lead: "Wer am Hafen vorbeigeht, soll sehen, dass man hier beraten wird, und wissen, wann offen ist.",
    background:
      "Im Herbst eröffnet ein zweiter Standort. Bis dahin soll klar sein, wofür das Haus steht, damit beide gleich auftreten.",
    problem:
      "Beratung ist der häufigste Grund, wiederzukommen. **Von außen sieht sie niemand.** Dazu stehen an drei Orten drei verschiedene Öffnungszeiten.",
    audience: "Menschen, die in der Nähe arbeiten oder wohnen und noch nie im Laden waren.",
    goals: ["Mehr Menschen kommen ein zweites Mal", "Weniger Anrufe wegen der Öffnungszeiten"],
    included: [
      "Tafel und Aufsteller am Eingang",
      "Startseite und Terminbuchung",
      "Schulung für das Team, ein halber Tag",
    ],
    excluded: ["Neues Logo", "Onlineshop"],
    results: [
      "Ein Konzept mit drei Beispielen",
      "Druckdaten für alle Schilder",
      "Startseite in zwei Sprachen",
    ],
    success: [
      "30 % kommen binnen drei Monaten wieder, heute sind es 18 %",
      "Höchstens fünf Anrufe pro Woche zu den Zeiten",
    ],
    budget: "18.000 € ohne USt",
  },
  start: ({ language, record }) => {
    const [first, ...others] = sectionsOf(record?.text ?? []);
    return {
      language,
      background: shorten(first?.paragraphs.join(" ") ?? "", 1_200),
      problem: shorten(others[0]?.paragraphs.join(" ") ?? "", 1_200),
      results: (others.find(({ points }) => points.length)?.points ?? [])
        .slice(0, 10)
        .map((point) => shorten(point, 200)),
    };
  },
  component: ({ config }) => <Brief {...config} />,
});

/** The title on the left and what there is to say on the right, below a thin line. Nothing if that is empty. */
function Part({
  title,
  given,
  children,
}: {
  title: string;
  given: string | string[];
  children: ReactNode;
}) {
  if (!(typeof given === "string" ? given.trim() : given.some((each) => each.trim()))) return null;
  return (
    <Row
      together={given.length < 12}
      style={{ borderTopWidth: 0.6, borderColor: LINE, paddingTop: 11, paddingBottom: 5, gap: 20 }}
    >
      <Text style={{ width: 118, flexShrink: 0, fontWeight: 600 }}>{title}</Text>
      <Box style={{ flex: 1 }}>{children}</Box>
    </Row>
  );
}

function Brief(props: z.output<typeof config>) {
  const {
    lead,
    background,
    problem,
    audience,
    goals,
    included,
    excluded,
    results,
    success,
    budget,
  } = props;
  const { record, t, day } = useAsset();
  const { accent } = useColors();
  if (!record) return null;
  const [from, until] = [record.fields.startsOn, record.fields.dueOn].map((each) =>
    String(each ?? ""),
  );
  const scope = [
    [t("Gehört dazu", "Part of it"), included],
    [t("Gehört nicht dazu", "Not part of it"), excluded],
  ] as const;
  return (
    <Sheet
      kicker={t("Projektsteckbrief", "Project brief")}
      title={record.title}
      lead={lead}
      facts={[
        [t("Für", "For"), record.company?.name],
        [t("Beginn", "Start"), from && day(from, "long")],
        [t("Fertig bis", "Due on"), until && day(until, "long")],
        ["Budget", budget],
      ]}
    >
      <Part title={t("Warum gerade jetzt", "Why now")} given={background}>
        <P>{background}</P>
      </Part>
      <Part title={t("Das Problem", "The problem")} given={problem}>
        <P>{problem}</P>
      </Part>
      <Part title={t("Für wen", "For whom")} given={audience}>
        <P>{audience}</P>
      </Part>
      <Part title={t("Ziele", "Goals")} given={goals}>
        <Points kind="number" items={goals} />
      </Part>
      <Part title={t("Umfang", "Scope")} given={[...included, ...excluded]}>
        <Row style={{ gap: 18 }}>
          {scope.map(
            ([title, items]) =>
              items.some(Boolean) && (
                <Box key={title} style={{ flex: 1 }}>
                  <Text style={{ fontWeight: 600, color: accent, marginBottom: 4 }}>{title}</Text>
                  <Points items={items} />
                </Box>
              ),
          )}
        </Row>
      </Part>
      <Part title={t("Was wir abliefern", "What we deliver")} given={results}>
        <Points items={results} />
      </Part>
      <Part
        title={t("Woran wir den Erfolg erkennen", "How we know that it worked")}
        given={success}
      >
        <Points kind="check" items={success} />
      </Part>
    </Sheet>
  );
}
