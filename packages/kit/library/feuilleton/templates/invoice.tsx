import { Body, Caption, Items, Paper, Payment, Sum, Sums } from "@unite/design";
import { Box, defineTemplate, text, useAsset, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Invoice", de: "Rechnung" },
  description: {
    en: "A loud invoice with all that the law wants on it. Almost everything comes from the invoice itself.",
    de: "Eine laute Rechnung mit allem, was das Gesetz verlangt. Fast alles kommt aus der Rechnung selbst.",
  },
  records: ["invoice"],
  needsRecord: true,
  prints: "invoice",
  config: z.strictObject({
    closing: text(
      { en: "At the end", de: "Zum Schluss" },
      {
        max: 600,
        hint: {
          en: "Below what the invoice says already",
          de: "Unter dem, was die Rechnung schon sagt",
        },
      },
    ),
  }),
  example: { closing: "" },
  component: ({ config }) => <Invoice closing={config.closing} />,
});

function Invoice({ closing }: { closing: string }) {
  const { record, t, day, money, percent } = useAsset();
  const invoice = record?.invoice;
  if (!invoice) return null;
  const { kind, number, buyer, currency, servedFrom, servedUntil, cancels, hasTax } = invoice;
  const names = {
    invoice: t("Rechnung", "Invoice"),
    advance: t("Anzahlungsrechnung", "Advance invoice"),
    cancellation: t("Stornorechnung", "Cancellation invoice"),
  };
  const isPeriod = servedUntil !== "" && servedUntil !== servedFrom;
  return (
    <Paper
      title={[names[kind], number].filter(Boolean).join(" ")}
      subtitle={invoice.subject}
      to={buyer}
      mark={invoice.isDraft ? t("ENTWURF", "DRAFT") : ""}
      facts={[
        [t("Rechnungsnummer", "Invoice number"), number || "–"],
        [t("Rechnungsdatum", "Invoice date"), invoice.issuedOn && day(invoice.issuedOn)],
        [
          isPeriod
            ? t("Leistungszeitraum", "Period of supply")
            : t("Leistungsdatum", "Date of supply"),
          servedFrom && (isPeriod ? `${day(servedFrom)} – ${day(servedUntil)}` : day(servedFrom)),
        ],
        [
          t("Zahlbar bis", "Due on"),
          kind !== "cancellation" && invoice.dueOn && day(invoice.dueOn),
        ],
        [
          t("Storniert Rechnung", "Cancels invoice"),
          cancels && `${cancels.number} ${t("vom", "of")} ${day(cancels.issuedOn)}`,
        ],
        [t("Ihre Referenz", "Your reference"), invoice.reference],
        [t("Ihre UID", "Your VAT number"), buyer.vatId],
      ]}
    >
      <Body>{invoice.text}</Body>
      <Items
        items={invoice.items}
        hasTax={hasTax}
        currency={currency}
        sums={
          <Sums
            sums={invoice}
            hasTax={hasTax}
            currency={currency}
            isLast={!invoice.advances.length}
          />
        }
      />
      {invoice.advances.length > 0 && (
        <Box together>
          {invoice.advances.map((advance) => (
            <Box key={advance.number}>
              <Sum
                label={`${t("Anzahlung", "Advance payment")} ${advance.number} ${t("vom", "of")} ${day(advance.issuedOn)}`}
                value={money(-advance.gross, currency)}
              />
              {advance.taxes
                .filter(({ tax }) => tax)
                .map(({ rate, tax }) => (
                  <Sum
                    key={rate}
                    label={`${t("darin USt", "including VAT")} ${percent(rate)}`}
                    value={money(-tax, currency)}
                  />
                ))}
            </Box>
          ))}
          <Sum
            label={t("Zu zahlen", "Amount due")}
            value={money(invoice.payable, currency)}
            isLast
          />
        </Box>
      )}
      {invoice.taxNote && <Body style={{ marginTop: 10 }}>{`${invoice.taxNote}.`}</Body>}
      {invoice.payable > 0 && (
        <Payment invoice={invoice}>
          {invoice.dueOn &&
            t(
              `Bitte überweisen Sie den Betrag bis ${day(invoice.dueOn)} auf unser Konto und geben Sie die Rechnungsnummer an.`,
              `Please transfer the amount by ${day(invoice.dueOn)} and mention the invoice number.`,
            )}
        </Payment>
      )}
      <Box style={{ marginTop: 6, gap: 6 }}>
        <Body>{closing}</Body>
        <Caption>{invoice.footer}</Caption>
      </Box>
    </Paper>
  );
}
