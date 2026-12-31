import { Card, Columns, Heading, P, Sheet, Signatures, Small } from "@unite/design";
import {
  Box,
  choice,
  day,
  defineTemplate,
  language,
  line,
  money,
  number,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  who: choice(
    { en: "Who keeps things secret", de: "Wer etwas geheim hält" },
    {
      both: { en: "Both", de: "Beide" },
      they: { en: "Only the other side", de: "Nur die andere Seite" },
    },
  ),
  purpose: text({ en: "What it is about", de: "Worum es geht" }, { max: 500 }),
  from: day({ en: "From", de: "Ab" }),
  years: number(
    { en: "Years it goes on after the end", de: "Jahre, die es danach noch gilt" },
    { min: 0, max: 30 },
  ),
  penalty: money({ en: "Penalty for each breach", de: "Vertragsstrafe je Verstoß" }),
  court: line({ en: "Place of the court", de: "Gerichtsstand" }, { max: 60 }),
  more: text({ en: "Agreed as well", de: "Außerdem vereinbart" }, { max: 1_500 }),
});

export default defineTemplate({
  name: { en: "Non-disclosure agreement", de: "Geheimhaltungsvereinbarung" },
  description: {
    en: "What two sides tell each other stays between them. Short, and for one or for both of them.",
    de: "Was zwei Seiten einander erzählen, bleibt unter ihnen. Kurz, und für eine Seite oder für beide.",
  },
  records: ["company", "contact"],
  config,
  example: {
    language: "de",
    who: "both",
    purpose: "Gespräche über eine Befragung am Hafen und einen neuen Auftritt von Hafen & Söhne.",
    from: "2026-02-02",
    years: 3,
    penalty: 0,
    court: "Wien",
    more: "",
  },
  start: ({ language, today }) => ({ language, who: "both", from: today, years: 3, penalty: 0 }),
  component: ({ config }) => <Secrecy {...config} />,
});

function Secrecy({ who, purpose, from, years, penalty, court, more }: z.output<typeof config>) {
  const { record, own, t, day, money } = useAsset();
  const other = record?.company ?? record?.contact;
  const isBoth = who === "both";
  const parties = [
    { name: own.name, address: own.address, role: isBoth ? "" : t("erzählt etwas", "discloses") },
    {
      name: other?.name ?? t("Die andere Seite", "The other side"),
      address: other?.address ?? [],
      role: isBoth ? "" : t("hält es geheim", "keeps it secret"),
    },
  ];
  const them = parties[1]?.name;
  const penaltyWords = money(penalty);
  // The first line of each is its title.
  const clauses = [
    `${t("Worum es geht", "What it is about")}\n${purpose}`,
    t(
      "Was geheim ist\nAlles, was eine Seite der anderen dazu mündlich, schriftlich oder auf andere Weise mitteilt und was nicht allgemein bekannt ist. Nicht geheim ist, was die andere Seite schon wusste, selbst herausgefunden oder rechtmäßig von jemand anderem erfahren hat.",
      "What is confidential\nEverything one side tells the other about it, in words, in writing or in any other way, unless it is generally known. What the other side already knew, found out by itself or lawfully learned from somebody else is not confidential.",
    ),
    t(
      `Was das bedeutet\n${isBoth ? "Beide Seiten verwenden es nur für diesen Zweck, schützen es wie eigene Geheimnisse und geben" : `${them} verwendet es nur für diesen Zweck, schützt es wie eigene Geheimnisse und gibt`} es nur an Personen weiter, die es dafür brauchen und selbst zur Verschwiegenheit verpflichtet sind.`,
      `What that means\n${isBoth ? "Both sides may" : `${them} may`} use it only for this purpose, must protect it like their own secrets, and may pass it on only to people who need it for that and are bound to secrecy themselves.`,
    ),
    t(
      "Ausnahme\nWas ein Gesetz, ein Gericht oder eine Behörde verlangt, darf mitgeteilt werden. Soweit es erlaubt ist, erfährt die andere Seite vorher davon.",
      "Exception\nWhat a law, a court or an authority demands may be disclosed. As far as that is allowed, the other side is told beforehand.",
    ),
    t(
      "Rückgabe\nAuf Verlangen werden Unterlagen zurückgegeben oder gelöscht, soweit sie nicht aufbewahrt werden müssen.",
      "Return\nOn request, documents are returned or deleted, unless they have to be kept by law.",
    ),
    t(
      `Dauer\nDie Vereinbarung gilt ab ${from ? day(from, "long") : "der Unterschrift"} ${years ? `und noch ${years} ${years === 1 ? "Jahr" : "Jahre"} nach dem` : "bis zum"} Ende der Zusammenarbeit.`,
      `Duration\nThe agreement applies from ${from ? day(from, "long") : "the day it is signed"} ${years ? `and for ${years} ${years === 1 ? "year" : "years"} after the` : "until the"} end of the cooperation.`,
    ),
    penalty > 0 &&
      t(
        `Vertragsstrafe\nFür jeden schuldhaften Verstoß sind ${penaltyWords} zu zahlen. Ein höherer Schaden kann zusätzlich verlangt werden.`,
        `Penalty\n${penaltyWords} is due for each culpable breach. Compensation for a greater loss can be claimed as well.`,
      ),
    `${t("Außerdem vereinbart", "Agreed as well")}\n${more}`,
    t(
      `Zum Schluss\nÄnderungen gelten nur schriftlich. Ist ein Punkt unwirksam, bleiben die anderen gültig. ${court && `Gerichtsstand ist ${court}.`}`,
      `Finally\nChanges are valid only in writing. If one point is invalid, the others still apply. ${court && `The place of jurisdiction is ${court}.`}`,
    ),
  ]
    .map((clause) => (clause || "").split(/\n([\s\S]*)/))
    .filter(([, words]) => words?.trim());
  return (
    <Sheet title={t("Geheimhaltungsvereinbarung", "Non-disclosure agreement")}>
      <Columns gap={12}>
        {parties.map(({ name, address, role }) => (
          <Card key={name}>
            <Text style={{ fontWeight: 600 }}>{name}</Text>
            <Text>{address.join(", ")}</Text>
            {role && <Small>{role}</Small>}
          </Card>
        ))}
      </Columns>
      {clauses.map(([title = "", words = ""], index) => (
        <Box key={title}>
          <Heading level={2}>{`${index + 1}. ${title}`}</Heading>
          <P style={{ marginBottom: 2 }}>{words}</P>
        </Box>
      ))}
      <Signatures people={parties.map(({ name }) => ({ name }))} />
    </Sheet>
  );
}
