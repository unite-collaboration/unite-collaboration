import { GREY, Letter, P, Signatures, Small, Sum, useColors } from "@unite/design";
import { Box, choice, day, defineTemplate, flag, line, Row, Text, useAsset, z } from "@unite/kit";

const config = z.strictObject({
  number: line({ en: "Number", de: "Nummer" }, { max: 30 }),
  receivedOn: day({ en: "Received on", de: "Erhalten am" }),
  method: choice(
    { en: "Paid by", de: "Bezahlt" },
    {
      transfer: { en: "Bank transfer", de: "Überweisung" },
      cash: { en: "Cash", de: "Bar" },
      card: { en: "Card", de: "Karte" },
    },
  ),
  purpose: line({ en: "For", de: "Wofür" }, { max: 160 }),
  signed: flag({ en: "Room for a signature", de: "Platz für eine Unterschrift" }),
});

export default defineTemplate({
  name: { en: "Receipt", de: "Zahlungsbestätigung" },
  description: {
    en: "Confirms that money has arrived: how much, from whom, when and what for.",
    de: "Bestätigt, dass Geld eingegangen ist: wie viel, von wem, wann und wofür.",
  },
  records: ["income"],
  needsRecord: true,
  config,
  example: {
    number: "Q-2026-008",
    receivedOn: "2026-04-10",
    method: "transfer",
    purpose: "Befragung am Hafen, erste Teilzahlung",
    signed: true,
  },
  start: ({ record, today }) => ({
    receivedOn: String(record?.fields.paidOn ?? today).slice(0, 10),
    method: "transfer",
    purpose: record?.title.slice(0, 160) ?? "",
  }),
  component: ({ config }) => <Receipt {...config} />,
});

function Receipt({ receivedOn, method, purpose, signed, ...props }: z.output<typeof config>) {
  const { record, own, t, day, money } = useAsset();
  const { pale, accent } = useColors();
  if (!record) return null;
  const amount = Number(record.fields.amount) || 0;
  const tax = Number(record.fields.tax) || 0;
  const from = record.company ?? record.contact;
  const rows = [
    [t("Erhalten von", "Received from"), from?.name],
    [t("Erhalten am", "Received on"), receivedOn && day(receivedOn, "long")],
    [
      t("Bezahlt", "Paid by"),
      {
        transfer: t("per Überweisung", "Bank transfer"),
        cash: t("in bar", "Cash"),
        card: t("mit Karte", "Card"),
      }[method],
    ],
    [t("Wofür", "For"), purpose],
  ].filter(([, value]) => value);
  return (
    <Letter
      title={t("Zahlungsbestätigung", "Receipt")}
      to={from && { name: from.name, person: record.contact?.name ?? "", address: from.address }}
      facts={[
        [t("Nummer", "Number"), props.number],
        [t("Datum", "Date"), receivedOn && day(receivedOn)],
      ]}
    >
      <P>
        {t(
          "Wir bestätigen dankend den Erhalt der folgenden Zahlung.",
          "We confirm with thanks that we have received the following payment.",
        )}
      </P>
      <Box style={{ backgroundColor: pale, borderRadius: 8, padding: 20, marginVertical: 10 }}>
        <Text style={{ fontSize: 8.5, color: accent, fontWeight: 600 }}>
          {t("Betrag erhalten", "Amount received")}
        </Text>
        <Text style={{ fontSize: 32, fontWeight: 700, letterSpacing: -0.8, lineHeight: 1.25 }}>
          {money(amount)}
        </Text>
        <Box style={{ marginTop: 14, gap: 5 }}>
          {rows.map(([label, value]) => (
            <Row key={label} style={{ gap: 10 }}>
              <Text style={{ width: 90, flexShrink: 0, color: GREY }}>{label}</Text>
              <Text style={{ flex: 1, fontWeight: 500 }}>{value}</Text>
            </Row>
          ))}
        </Box>
      </Box>
      {tax > 0 && (
        <Box>
          <Sum label={t("Nettobetrag", "Net amount")} value={money(amount - tax)} />
          <Sum label={t("darin enthaltene USt", "VAT included")} value={money(tax)} />
        </Box>
      )}
      <Small style={{ marginTop: 6 }}>
        {t(
          "Diese Bestätigung ersetzt keine Rechnung und berechtigt nicht zum Vorsteuerabzug.",
          "This receipt does not replace an invoice and does not entitle anybody to deduct VAT.",
        )}
      </Small>
      {signed && (
        <Box style={{ marginTop: 20 }}>
          <Signatures people={[{ name: own.name }]} />
        </Box>
      )}
    </Letter>
  );
}
