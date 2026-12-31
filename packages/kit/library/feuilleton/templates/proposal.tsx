import {
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Paper,
  Photo,
  Points,
  Prices,
  RecordText,
  Signatures,
  sizeFor,
  toneField,
} from "@unite/design";
import { Box, choice, defineTemplate, group, image, list, text, useAsset, z } from "@unite/kit";

const signature = choice(
  { en: "To sign", de: "Zum Unterschreiben" },
  {
    none: { en: "Nothing", de: "Nichts" },
    customer: { en: "The customer", de: "Der Kunde" },
    both: { en: "Both", de: "Beide" },
  },
);

export default defineTemplate({
  name: { en: "Proposal", de: "Angebot" },
  description: {
    en: "A proposal with a cover in colour, its text, all prices and room for a signature.",
    de: "Ein Angebot mit farbigem Titelblatt, seinem Text, allen Preisen und Platz für eine Unterschrift.",
  },
  records: ["proposal"],
  needsRecord: true,
  prints: "proposal",
  config: z.strictObject({
    cover: group(
      { en: "Cover", de: "Titelblatt" },
      {
        tone: toneField(),
        lead: text({ en: "Below the title", de: "Unter dem Titel" }, { max: 240 }),
        image: image({ en: "Picture", de: "Bild" }),
      },
    ),
    included: list(
      { en: "Included", de: "Enthalten" },
      text({ en: "Entry", de: "Punkt" }, { max: 200 }),
      { max: 20 },
    ),
    excluded: list(
      { en: "Not included", de: "Nicht enthalten" },
      text({ en: "Entry", de: "Punkt" }, { max: 200 }),
      { max: 20 },
    ),
    closing: text({ en: "At the end", de: "Zum Schluss" }, { max: 1_500 }),
    signature,
  }),
  example: {
    cover: {
      tone: "blue",
      lead: "Vier Wochen, 24 Gespräche und am Ende drei Entscheidungen, die sich gut anfühlen.",
      image: "",
    },
    included: [
      "Leitfaden, Gespräche und Auswertung",
      "Ein Termin, um die Ergebnisse zu besprechen",
    ],
    excluded: ["Fahrtkosten außerhalb von Linz"],
    closing: "Wir freuen uns auf die Zusammenarbeit.",
    signature: "customer",
  },
  start: { cover: { tone: "red", lead: "", image: "" }, signature: "none" },
  component: ({ config }) => <Proposal {...config} />,
});

interface Props {
  cover: { tone: ReturnType<typeof toneField>["_output"]; lead: string; image: string };
  included: string[];
  excluded: string[];
  closing: string;
  signature: "none" | "customer" | "both";
}

function Proposal({ cover, included, excluded, closing, signature: who }: Props) {
  const { record, own, t, day } = useAsset();
  const proposal = record?.proposal;
  if (!record || !proposal) return null;
  const { number, version, buyer } = proposal;
  const people = [
    { name: buyer.person || buyer.name, role: buyer.person ? buyer.name : "" },
    ...(who === "both" ? [{ name: own.name }] : []),
  ];
  const name = [
    [t("Angebot", "Proposal"), number].filter(Boolean).join(" "),
    !proposal.isFirstVersion && `Version ${version}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <Canvas tone={cover.tone} padding={0}>
        <Photo src={cover.image} seed={proposal.title || name} style={{ height: 390 }} />
        <Box style={{ flex: 1, padding: 48, justifyContent: "space-between" }}>
          <Box>
            <Kicker>{name}</Kicker>
            <Headline size={sizeFor(proposal.title, 54, 40)}>{proposal.title}</Headline>
            <Lead>{cover.lead}</Lead>
          </Box>
          <Box style={{ gap: 10 }}>
            <Caption size={9}>{`${t("Für", "For")} ${buyer.name}, ${day(proposal.day)}`}</Caption>
            <Brand size={13} />
          </Box>
        </Box>
      </Canvas>
      <Paper
        title={name}
        subtitle={proposal.title}
        to={buyer}
        facts={[
          [t("Angebotsnummer", "Proposal number"), number],
          [t("Datum", "Date"), day(proposal.day)],
          [t("Gültig bis", "Valid until"), proposal.validUntil && day(proposal.validUntil)],
          [t("Ihre UID", "Your VAT number"), buyer.vatId],
        ]}
      >
        <RecordText blocks={record.text} />
        <Listed title={t("Enthalten", "Included")} items={included} />
        <Listed title={t("Nicht enthalten", "Not included")} items={excluded} />
        <Box style={{ marginTop: 14 }}>
          <Prices proposal={proposal} />
        </Box>
        <Body>{closing}</Body>
        {who !== "none" && (
          <Box together style={{ marginTop: 16 }}>
            <Body size={9.5}>
              {t(
                "Mit der Unterschrift nehmen Sie dieses Angebot an.",
                "By signing, you accept this proposal.",
              )}
            </Body>
            <Signatures people={people} />
          </Box>
        )}
      </Paper>
    </>
  );
}

const Listed = ({ title, items }: { title: string; items: string[] }) =>
  items.some(Boolean) && (
    <Box style={{ marginTop: 14 }}>
      <Headline size="xs" style={{ marginBottom: 6 }}>
        {title}
      </Headline>
      <Points items={items} />
    </Box>
  );
