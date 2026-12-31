import { Card, Columns, Heading, Letter, P, Points, Prices, Small } from "@unite/design";
import { Box, day, defineTemplate, line, list, Text, text, useAsset, z } from "@unite/kit";

const config = z.strictObject({
  day: day({ en: "Date", de: "Datum" }),
  orderedOn: day({ en: "Ordered on", de: "Bestellt am" }),
  reference: line({ en: "Their order number", de: "Bestellnummer des Kunden" }, { max: 20 }),
  startsOn: day({ en: "We start on", de: "Wir beginnen am" }),
  doneOn: day({ en: "Done by", de: "Fertig bis" }),
  contact: line({ en: "Who to talk to", de: "Ansprechperson" }, { max: 60 }),
  steps: list(
    { en: "What comes next", de: "So geht es weiter" },
    line({ en: "Step", de: "Schritt" }, { max: 160 }),
    { max: 6 },
  ),
  closing: text({ en: "At the end", de: "Zum Schluss" }, { max: 600 }),
});

export default defineTemplate({
  name: { en: "Order confirmation", de: "Auftragsbestätigung" },
  description: {
    en: "Confirms an order after a proposal was accepted, with its prices, the dates and the next steps.",
    de: "Bestätigt einen Auftrag nach einem angenommenen Angebot, mit Preisen, Terminen und den nächsten Schritten.",
  },
  records: ["proposal"],
  needsRecord: true,
  config,
  example: {
    day: "2026-02-24",
    orderedOn: "2026-02-23",
    reference: "PO-7781",
    startsOn: "2026-03-02",
    doneOn: "2026-04-10",
    contact: "Aylin Berger",
    steps: [
      "Bis 27. Februar schicken wir Ihnen den Leitfaden zur Freigabe.",
      "Ab 2. März sind wir vor Ort. Bitte sagen Sie Ihrem Team Bescheid.",
      "Am 10. April besprechen wir gemeinsam die Ergebnisse.",
    ],
    closing: "Wir freuen uns auf die Zusammenarbeit.",
  },
  start: ({ today }) => ({ day: today }),
  component: ({ config }) => <Confirmation {...config} />,
});

function Confirmation({ orderedOn, steps, closing, ...props }: z.output<typeof config>) {
  const { record, own, t, day } = useAsset();
  const proposal = record?.proposal;
  if (!proposal) return null;
  const { number, buyer } = proposal;
  const cards = [
    { title: t("Beginn", "Start"), words: props.startsOn && day(props.startsOn, "long") },
    { title: t("Fertig bis", "Done by"), words: props.doneOn && day(props.doneOn, "long") },
    { title: t("Ihre Ansprechperson", "Your contact"), words: props.contact, small: own.phone },
  ].filter(({ words }) => words);
  return (
    <Letter
      title={t("Auftragsbestätigung", "Order confirmation")}
      subtitle={proposal.title}
      to={buyer}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day)],
        [t("Zu Angebot", "For proposal"), number && `${number}, ${day(proposal.day)}`],
        [t("Ihre Bestellnummer", "Your order number"), props.reference],
        [t("Ihre UID", "Your VAT number"), buyer.vatId],
      ]}
    >
      <P>
        {orderedOn
          ? t(
              `Vielen Dank für Ihren Auftrag vom ${day(orderedOn, "long")}. Wir bestätigen ihn hiermit wie folgt.`,
              `Thank you for your order of ${day(orderedOn, "long")}. We hereby confirm it as follows.`,
            )
          : t(
              "Vielen Dank für Ihren Auftrag. Wir bestätigen ihn hiermit wie folgt.",
              "Thank you for your order. We hereby confirm it as follows.",
            )}
      </P>
      {cards.length > 0 && (
        <Box style={{ marginVertical: 6 }}>
          <Columns gap={10}>
            {cards.map(({ title, words, small }) => (
              <Card key={title}>
                <Small>{title}</Small>
                <Text style={{ fontWeight: 600 }}>{words}</Text>
                {small && <Small>{small}</Small>}
              </Card>
            ))}
          </Columns>
        </Box>
      )}
      {steps.some(Boolean) && (
        <Heading level={2}>{t("So geht es weiter", "What comes next")}</Heading>
      )}
      <Points kind="number" items={steps} />
      <Prices proposal={proposal} />
      <P>{closing}</P>
    </Letter>
  );
}
