import { GREY, Letter, P, Points, Small } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  language,
  line,
  list,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  day: day({ en: "Date", de: "Datum" }),
  reference: line({ en: "Reference", de: "Zeichen" }, { max: 24 }),
  subject: line({ en: "Subject", de: "Betreff" }, { max: 90 }),
  text: text(
    { en: "Text", de: "Text" },
    { max: 6_000, hint: { en: "With the salutation", de: "Mit der Anrede" } },
  ),
  closing: line({ en: "Closing", de: "Grußformel" }, { max: 60 }),
  name: line({ en: "Signed by", de: "Unterschrift von" }, { max: 60 }),
  role: line({ en: "Role", de: "Funktion" }, { max: 60 }),
  enclosures: list(
    { en: "Enclosures", de: "Beilagen" },
    line({ en: "Enclosure", de: "Beilage" }, { max: 90 }),
    { max: 8 },
  ),
});

export default defineTemplate({
  name: { en: "Letter", de: "Brief" },
  description: {
    en: "A business letter for an envelope with a window, addressed to a contact or a company.",
    de: "Ein Geschäftsbrief für ein Fensterkuvert, gerichtet an einen Kontakt oder eine Firma.",
  },
  records: ["contact", "company"],
  config,
  example: {
    language: "de",
    day: "2026-04-08",
    reference: "Hafen / 2026-04",
    subject: "Die Ergebnisse der Befragung und wie es weitergeht",
    text: "Guten Tag Frau Sommer,\n\nvielen Dank für das offene Gespräch am Donnerstag. Wie besprochen schicke ich Ihnen die Zusammenfassung der 24 Interviews, die wir im März am Hafen geführt haben.\n\nDas Wichtigste vorweg: Die Menschen kommen **wegen der Beratung**, nicht wegen der Preise. Wer einmal beraten wurde, kommt deutlich öfter wieder. Gleichzeitig weiß kaum jemand, wann am Samstag geöffnet ist.\n\nIch schlage vor, dass wir uns in der Woche ab 20. April für zwei Stunden zusammensetzen und entscheiden, was davon bis zum Sommer umgesetzt wird. Passt Ihnen der **Mittwoch, 22. April, um 10 Uhr** bei Ihnen in Linz?\n\nWenn Sie vorab Fragen haben, rufen Sie mich gerne an.",
    closing: "Mit freundlichen Grüßen",
    name: "Aylin Berger",
    role: "Projektleitung",
    enclosures: ["Zusammenfassung der Interviews", "Vorschlag für den Ablauf des Termins"],
  },
  start: ({ record, language, today }) => {
    const name = record?.contact?.name;
    const hello = language === "de" ? "Guten Tag" : "Dear";
    return {
      language,
      day: today,
      text: name ? `${hello} ${name},\n\n` : "",
      closing: language === "de" ? "Mit freundlichen Grüßen" : "Kind regards",
    };
  },
  component: ({ config }) => <BusinessLetter {...config} />,
});

function BusinessLetter(props: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const { subject, closing, name, role, enclosures } = props;
  const to = record?.company ?? record?.contact;
  return (
    <Letter
      title={subject}
      to={to ? { name: to.name, person: record?.contact?.name ?? "", address: to.address } : null}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day, "long")],
        [t("Unser Zeichen", "Our reference"), props.reference],
      ]}
    >
      <P style={{ marginBottom: 10 }}>{props.text}</P>
      <Box together style={{ marginTop: 6 }}>
        <Text>{closing}</Text>
        <Box style={{ height: 40 }} />
        <Text style={{ fontWeight: 600 }}>{name}</Text>
        <Text style={{ color: GREY }}>{role}</Text>
      </Box>
      {enclosures.some(Boolean) && (
        <Box together style={{ marginTop: 22 }}>
          <Small style={{ marginBottom: 4 }}>{t("Beilagen", "Enclosures")}</Small>
          <Points items={enclosures} />
        </Box>
      )}
    </Letter>
  );
}
