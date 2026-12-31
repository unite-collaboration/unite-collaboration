import { Heading, Letter, P, Points, Prices, RecordText, Signatures, Small } from "@unite/design";
import { Box, choice, defineTemplate, list, text, useAsset, z } from "@unite/kit";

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
    en: "A proposal with its text, all prices and room for a signature.",
    de: "Ein Angebot mit seinem Text, allen Preisen und Platz für eine Unterschrift.",
  },
  records: ["proposal"],
  needsRecord: true,
  prints: "proposal",
  config: z.strictObject({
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
    included: [
      "Leitfaden, Gespräche und Auswertung",
      "Ein Termin, um die Ergebnisse zu besprechen",
    ],
    excluded: ["Fahrtkosten außerhalb von Linz"],
    closing: "Wir freuen uns auf die Zusammenarbeit.",
    signature: "customer",
  },
  start: { signature: "none" },
  component: ({ config }) => <Proposal {...config} />,
});

function Proposal({
  included,
  excluded,
  closing,
  signature: who,
}: {
  included: string[];
  excluded: string[];
  closing: string;
  signature: "none" | "customer" | "both";
}) {
  const { record, own, t, day } = useAsset();
  const proposal = record?.proposal;
  if (!record || !proposal) return null;
  const { number, version, buyer } = proposal;
  const people = [
    { name: buyer.person || buyer.name, role: buyer.person ? buyer.name : "" },
    ...(who === "both" ? [{ name: own.name }] : []),
  ];
  return (
    <Letter
      title={[
        [t("Angebot", "Proposal"), number].filter(Boolean).join(" "),
        !proposal.isFirstVersion && `Version ${version}`,
      ]
        .filter(Boolean)
        .join(", ")}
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
      {included.some(Boolean) && <Heading level={2}>{t("Enthalten", "Included")}</Heading>}
      <Points items={included} />
      {excluded.some(Boolean) && (
        <Heading level={2}>{t("Nicht enthalten", "Not included")}</Heading>
      )}
      <Points items={excluded} />
      <Box style={{ marginTop: 8 }}>
        <Prices proposal={proposal} />
      </Box>
      <P>{closing}</P>
      {who !== "none" && (
        <Box together>
          <Small>
            {t(
              "Mit der Unterschrift nehmen Sie dieses Angebot an.",
              "By signing, you accept this proposal.",
            )}
          </Small>
          <Signatures people={people} />
        </Box>
      )}
    </Letter>
  );
}
