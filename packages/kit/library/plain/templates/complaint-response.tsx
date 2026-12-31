import { GREY, Heading, Letter, Note, P, Points, Quote } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  language,
  line,
  list,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  day: day({ en: "Date", de: "Datum" }),
  subject: line({ en: "Subject", de: "Betreff" }, { max: 90 }),
  hello: line({ en: "Salutation", de: "Anrede" }, { max: 60 }),
  receivedOn: day({ en: "Complaint of", de: "Beschwerde vom" }),
  quote: text({ en: "What was said", de: "Was gesagt wurde" }, { max: 600 }),
  answer: text(
    { en: "Our answer", de: "Unsere Antwort" },
    {
      max: 1_800,
      hint: {
        en: "What happened, and that you are sorry",
        de: "Was passiert ist und dass es Ihnen leidtut",
      },
    },
  ),
  steps: list(
    { en: "What we do about it", de: "Was wir jetzt tun" },
    line({ en: "Step", de: "Schritt" }, { max: 160 }),
    { max: 6 },
  ),
  offer: text({ en: "To make up for it", de: "Als Wiedergutmachung" }, { max: 300 }),
  name: line({ en: "Signed by", de: "Unterschrift von" }, { max: 60 }),
  contact: line({ en: "How to reach them", de: "Direkt erreichbar unter" }, { max: 80 }),
});

export default defineTemplate({
  name: { en: "Answer to a complaint", de: "Antwort auf eine Beschwerde" },
  description: {
    en: "Takes a complaint seriously: what was said, what happened, and what you do about it.",
    de: "Nimmt eine Beschwerde ernst: was gesagt wurde, was passiert ist und was Sie jetzt tun.",
  },
  records: ["feedback", "contact"],
  config,
  example: {
    language: "de",
    day: "2026-04-17",
    subject: "Ihre Rückmeldung zu den Öffnungszeiten",
    hello: "Guten Tag Frau Sommer,",
    receivedOn: "2026-04-14",
    quote:
      "Auf der Tafel steht, dass am Samstag bis 17 Uhr offen ist. Drei Leute standen um 15 Uhr vor verschlossener Tür.",
    answer:
      "danke, dass Sie uns das geschrieben haben. Sie haben recht: Auf der Tafel steht eine falsche Zeit. Wir haben den letzten Entwurf gedruckt statt den, den Sie freigegeben haben. **Das war unser Fehler, und es tut uns leid.**",
    steps: [
      "Heute überkleben wir die falsche Zeile vor Ort.",
      "Bis 24. April tauschen wir die Tafel aus, ohne Kosten für Sie.",
      "Ab sofort drucken wir nur noch, was zwei Personen verglichen haben.",
    ],
    offer: "Für den Ärger ziehen wir 10 % von der nächsten Rechnung ab.",
    name: "Jonas Falk",
    contact: "jonas@nordlicht.example",
  },
  start: ({ record, language, today }) => {
    const isFeedback = record?.type === "feedback";
    const name = record?.contact?.name;
    return {
      language,
      day: today,
      subject: language === "de" ? "Ihre Rückmeldung" : "Your feedback",
      hello: name ? `${language === "de" ? "Guten Tag" : "Dear"} ${name},`.slice(0, 60) : "",
      receivedOn: isFeedback ? String(record.fields.saidOn ?? "").slice(0, 10) : "",
      quote: isFeedback ? shorten(String(record.fields.statement ?? record.title), 600) : "",
    };
  },
  component: ({ config }) => <Answer {...config} />,
});

function Answer(props: z.output<typeof config>) {
  const { subject, hello, receivedOn, quote, answer, steps, offer, name, contact } = props;
  const { record, own, t, day } = useAsset();
  const to = record?.contact ?? record?.company;
  const received = receivedOn && day(receivedOn);
  return (
    <Letter
      title={subject}
      to={
        to
          ? {
              name: record?.company?.name ?? to.name,
              person: record?.contact?.name ?? "",
              address: to.address,
            }
          : null
      }
      facts={[
        [t("Datum", "Date"), props.day && day(props.day)],
        [t("Ihre Nachricht vom", "Your message of"), received],
      ]}
    >
      <P>{hello}</P>
      <P>{answer}</P>
      {quote.trim() && (
        <Quote
          words={quote.trim()}
          name={[t("Ihre Nachricht", "Your message"), received].filter(Boolean).join(", ")}
        />
      )}
      {steps.some(Boolean) && (
        <Heading level={2}>{t("Was wir jetzt tun", "What we do about it")}</Heading>
      )}
      <Points kind="number" items={steps} />
      {offer.trim() && <Note title={t("Als Wiedergutmachung", "To make up for it")}>{offer}</Note>}
      <Box together style={{ marginTop: 10 }}>
        <P>
          {t(
            "Wenn noch etwas offen ist, melden Sie sich bitte direkt bei mir.",
            "If anything is still open, please get in touch with me directly.",
          )}
        </P>
        <Text>{t("Mit freundlichen Grüßen", "Kind regards")}</Text>
        <Box style={{ height: 38 }} />
        <Text style={{ fontWeight: 600 }}>{name || own.name}</Text>
        <Text style={{ color: GREY }}>{contact || own.phone}</Text>
      </Box>
    </Letter>
  );
}
