import { Letter, P, Payment, Sum, Table } from "@unite/design";
import { Box, choice, day, defineTemplate, money, text, useAsset, z } from "@unite/kit";

const config = z.strictObject({
  step: choice(
    { en: "Which one", de: "Stufe" },
    {
      friendly: { en: "Friendly reminder", de: "Zahlungserinnerung" },
      second: { en: "Second reminder", de: "Zweite Mahnung" },
      last: { en: "Last reminder", de: "Letzte Mahnung" },
    },
  ),
  day: day({ en: "Date", de: "Datum" }),
  payUntil: day({ en: "Pay by", de: "Zahlbar bis" }),
  received: money({ en: "Already paid", de: "Schon bezahlt" }),
  fee: money({ en: "Reminder fee", de: "Mahnspesen" }),
  closing: text({ en: "At the end", de: "Zum Schluss" }, { max: 600 }),
});

export default defineTemplate({
  name: { en: "Payment reminder", de: "Zahlungserinnerung" },
  description: {
    en: "Reminds somebody of an invoice that is overdue, in three steps from friendly to firm.",
    de: "Erinnert an eine überfällige Rechnung, in drei Stufen von freundlich bis bestimmt.",
  },
  records: ["invoice"],
  needsRecord: true,
  config,
  example: {
    step: "friendly",
    day: "2026-04-24",
    payUntil: "2026-05-04",
    received: 0,
    fee: 0,
    closing: "Wenn etwas unklar ist, rufen Sie uns bitte an: Wir finden sicher eine Lösung.",
  },
  start: ({ today }) => ({ step: "friendly", day: today, received: 0, fee: 0 }),
  component: ({ config }) => <Reminder {...config} />,
});

function Reminder({ step, payUntil, received, fee, closing, ...props }: z.output<typeof config>) {
  const { record, t, day, money } = useAsset();
  const invoice = record?.invoice;
  if (!invoice) return null;
  const { number, currency, payable, dueOn, issuedOn } = invoice;
  const open = payable - received + fee;
  const until = payUntil && day(payUntil, "long");
  const words = {
    friendly: {
      title: t("Zahlungserinnerung", "Payment reminder"),
      intro: t(
        "sicher ist es im Alltag untergegangen: Für die folgende Rechnung haben wir noch keinen vollständigen Zahlungseingang. Haben Sie in den letzten Tagen überwiesen, betrachten Sie dieses Schreiben bitte als erledigt.",
        "this has probably just slipped by: we have not yet received the full payment for the following invoice. If you have paid within the last few days, please ignore this letter.",
      ),
    },
    second: {
      title: t("Zweite Mahnung", "Second reminder"),
      intro: t(
        "trotz unserer Erinnerung ist die folgende Rechnung noch offen. Bitte begleichen Sie den Betrag innerhalb der neuen Frist.",
        "despite our reminder, the following invoice is still open. Please pay the amount by the new date.",
      ),
    },
    last: {
      title: t("Letzte Mahnung", "Last reminder"),
      intro: t(
        "die folgende Rechnung ist trotz mehrerer Schreiben noch immer offen. Geht der Betrag nicht fristgerecht ein, übergeben wir die Forderung ohne weitere Ankündigung zur Eintreibung. Dadurch entstehen Ihnen zusätzliche Kosten.",
        "the following invoice is still open despite several letters. If the amount does not arrive in time, we will pass the claim on for collection without further notice. This will cause additional costs for you.",
      ),
    },
  }[step];
  return (
    <Letter
      title={words.title}
      subtitle={[t("Rechnung", "Invoice"), number].filter(Boolean).join(" ")}
      to={invoice.buyer}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day)],
        [t("Rechnungsnummer", "Invoice number"), number],
        [t("Neue Frist", "New due date"), payUntil && day(payUntil)],
        [t("Ihre Referenz", "Your reference"), invoice.reference],
      ]}
    >
      <P>{t("Sehr geehrte Damen und Herren,", "Dear Sir or Madam,")}</P>
      <P>{words.intro}</P>
      <Table
        columns={[
          { title: t("Rechnung", "Invoice"), width: 70 },
          { title: t("Betreff", "Subject") },
          { title: t("Rechnungsdatum", "Invoice date"), width: 72 },
          { title: t("War fällig am", "Was due on"), width: 68 },
          { title: t("Betrag", "Amount"), width: 76, align: "right" },
        ]}
        rows={[
          [
            number,
            invoice.subject,
            issuedOn && day(issuedOn),
            dueOn && day(dueOn),
            money(payable, currency),
          ],
        ]}
      />
      <Box together style={{ marginVertical: 4 }}>
        {received !== 0 && (
          <Sum label={t("Schon bezahlt", "Already paid")} value={money(-received, currency)} />
        )}
        {fee !== 0 && <Sum label={t("Mahnspesen", "Reminder fee")} value={money(fee, currency)} />}
        <Sum label={t("Offener Betrag", "Amount open")} value={money(open, currency)} isLast />
      </Box>
      {/* The code of the invoice is about its whole amount, so it is shown only as long as that is right. */}
      <Payment code={open === payable ? invoice.paymentCode : ""} reference={number}>
        {until
          ? t(
              `Bitte überweisen Sie den offenen Betrag bis ${until}.`,
              `Please transfer the open amount by ${until}.`,
            )
          : t("Bitte überweisen Sie den offenen Betrag.", "Please transfer the open amount.")}
      </Payment>
      <Box style={{ marginTop: 14 }}>
        <P>{closing}</P>
      </Box>
    </Letter>
  );
}
