import { P, Sheet, Small, useColors } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  number,
  Row,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const section = group(
  { en: "Section", de: "Punkt" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    text: text({ en: "Text", de: "Text" }, { max: 1_500 }),
  },
);
const config = z.strictObject({
  language: language(),
  validFrom: day({ en: "Valid from", de: "Gültig ab" }),
  consumers: flag({ en: "Also for consumers", de: "Auch für Verbraucher" }),
  paymentDays: number({ en: "Days to pay", de: "Tage zum Bezahlen" }, { min: 0, max: 90 }),
  rounds: number(
    { en: "Rounds of changes included", de: "Enthaltene Korrekturrunden" },
    { min: 0, max: 10 },
  ),
  court: line({ en: "Place of the court", de: "Gerichtsstand" }, { max: 60 }),
  more: list({ en: "Further sections", de: "Weitere Punkte" }, section, { max: 12 }),
});

export default defineTemplate({
  name: { en: "Terms of service", de: "Allgemeine Geschäftsbedingungen" },
  description: {
    en: "Short terms for services in plain words, as a draft for a lawyer to check.",
    de: "Kurze Geschäftsbedingungen für Dienstleistungen in klaren Worten, als Entwurf für die rechtliche Prüfung.",
  },
  records: [],
  config,
  example: {
    language: "de",
    validFrom: "2026-01-01",
    consumers: false,
    paymentDays: 14,
    rounds: 2,
    court: "Wien",
    more: [
      {
        title: "Beispiele",
        text: "Wir dürfen fertige Arbeiten als Beispiel zeigen, solange Sie nicht widersprechen.",
      },
    ],
  },
  start: ({ language, today }) => ({ language, validFrom: today, paymentDays: 14, rounds: 2 }),
  component: ({ config }) => <Terms {...config} />,
});

function Terms(props: z.output<typeof config>) {
  const { validFrom, consumers, paymentDays, rounds, court, more } = props;
  const { own, t, day } = useAsset();
  const { accent } = useColors();
  const isB2b = !consumers;
  // The first line of each is its title.
  const sections = [
    t(
      `Wofür sie gelten\nDiese Bedingungen gelten für alle Aufträge an ${own.name}. ${isB2b ? "Sie richten sich an Unternehmen. Andere Bedingungen gelten nur, wenn wir ihnen schriftlich zustimmen." : "Sind Sie Verbraucher, gehen zwingende Rechte zu Ihrem Schutz immer vor."}`,
      `What they are for\nThese terms apply to all orders placed with ${own.name}. ${isB2b ? "They are meant for businesses. Other terms apply only if we agree to them in writing." : "If you are a consumer, mandatory rights that protect you always come first."}`,
    ),
    t(
      "Angebot und Auftrag\nEin Auftrag kommt zustande, wenn Sie unser Angebot annehmen oder wir Ihre Bestellung bestätigen. Was dazugehört, steht im Angebot.",
      "Proposal and order\nThere is a contract once you accept our proposal or we confirm your order. What is part of it is in the proposal.",
    ),
    t(
      "Zusammenarbeit\nSie geben uns rechtzeitig, was wir für die Arbeit brauchen, und nennen uns eine Ansprechperson. Verzögert sich das, verschieben sich unsere Termine entsprechend.",
      "Working together\nYou give us in good time what we need for the work, and name somebody we can talk to. If that is delayed, our dates move accordingly.",
    ),
    t(
      `Änderungen\n${rounds ? `${rounds === 1 ? "Eine Korrekturrunde ist" : `${rounds} Korrekturrunden sind`} im Preis enthalten. ` : ""}Was darüber hinausgeht, bieten wir gesondert an, bevor wir damit beginnen.`,
      `Changes\n${rounds ? `${rounds === 1 ? "One round of changes is" : `${rounds} rounds of changes are`} included in the price. ` : ""}For anything beyond that, we make a separate offer before we start.`,
    ),
    t(
      `Preise und Zahlung\nAlle Preise verstehen sich ${isB2b ? "ohne" : "inklusive"} Umsatzsteuer. Rechnungen sind ${paymentDays ? `binnen ${paymentDays} Tagen` : "sofort"} ohne Abzug zu bezahlen. Bei Verzug gelten die gesetzlichen Zinsen.`,
      `Prices and payment\nAll prices are ${isB2b ? "without" : "with"} VAT. Invoices are to be paid in full ${paymentDays ? `within ${paymentDays} days` : "at once"}. The statutory interest applies to late payments.`,
    ),
    t(
      "Rechte an Ergebnissen\nMit der vollständigen Bezahlung dürfen Sie die Ergebnisse für den vereinbarten Zweck zeitlich und örtlich unbegrenzt nutzen. Entwürfe, die Sie nicht nehmen, bleiben bei uns.",
      "Rights to the results\nOnce everything is paid, you may use the results for the agreed purpose, at any time and anywhere. Drafts you do not take remain ours.",
    ),
    t(
      "Mängel und Haftung\nEs gelten die gesetzlichen Rechte bei Mängeln. Wir haften bei Vorsatz und grober Fahrlässigkeit, bei Schäden an Personen immer. Bei leichter Fahrlässigkeit haften wir sonst nur, soweit das Gesetz es verlangt.",
      "Defects and liability\nThe statutory rights apply in case of defects. We are liable for intent and gross negligence, and always for injury to people. For slight negligence we are otherwise liable only as far as the law demands it.",
    ),
    t(
      "Vertraulichkeit und Daten\nWas wir voneinander erfahren, bleibt unter uns. Personenbezogene Daten verarbeiten wir nur für den Auftrag und nach dem Gesetz.",
      "Confidentiality and data\nWhat we learn from each other stays between us. We process personal data only for the order and in line with the law.",
    ),
    ...more.map(({ title, text }) => `${title}\n${text}`),
    t(
      `Recht und Gericht\nEs gilt das Recht am Sitz von ${own.name}. ${court && isB2b ? `Gerichtsstand ist ${court}. ` : ""}Ist ein Punkt unwirksam, bleiben die anderen gültig.`,
      `Law and court\nThe law at the seat of ${own.name} applies. ${court && isB2b ? `The place of jurisdiction is ${court}. ` : ""}If one point is invalid, the others still apply.`,
    ),
  ].map((section) => section.split(/\n([\s\S]*)/));
  return (
    <Sheet
      title={t("Allgemeine Geschäftsbedingungen", "Terms of service")}
      lead={
        validFrom &&
        t(`Gültig ab ${day(validFrom, "long")}`, `Valid from ${day(validFrom, "long")}`)
      }
    >
      {sections.map(([title, words = ""], index) => (
        <Row key={String(index)} together style={{ marginBottom: 9 }}>
          <Text style={{ width: 26, flexShrink: 0, fontWeight: 600, color: accent }}>
            {index + 1}
          </Text>
          <Text style={{ width: 118, flexShrink: 0, paddingRight: 12, fontWeight: 600 }}>
            {title}
          </Text>
          <Box style={{ flex: 1 }}>
            <P style={{ marginBottom: 0 }}>{words}</P>
          </Box>
        </Row>
      ))}
      <Small style={{ marginTop: 8 }}>
        {[own.name, ...own.address, own.registerNumber, own.email].filter(Boolean).join(" · ")}
      </Small>
    </Sheet>
  );
}
