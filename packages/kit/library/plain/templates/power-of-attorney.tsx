import { GREY, P, Points, Sheet, Signatures, Small, useColors } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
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
  signer: line(
    { en: "Who signs for the company", de: "Wer für die Firma unterschreibt" },
    { max: 60 },
  ),
  role: line({ en: "Role", de: "Funktion" }, { max: 60 }),
  person: line(
    { en: "Born on, or number of an ID", de: "Geboren am oder Ausweisnummer" },
    { max: 60, hint: { en: "Many offices ask for it", de: "Viele Ämter verlangen das" } },
  ),
  matters: list(
    { en: "May do", de: "Darf" },
    line({ en: "Matter", de: "Angelegenheit" }, { max: 160 }),
    { max: 10 },
  ),
  limits: text({ en: "Not included", de: "Nicht umfasst" }, { max: 500 }),
  from: day({ en: "From", de: "Ab" }),
  until: day({ en: "Until", de: "Bis" }),
  passOn: flag({ en: "May pass it on to others", de: "Darf sie an andere weitergeben" }),
});

export default defineTemplate({
  name: { en: "Power of attorney", de: "Vollmacht" },
  description: {
    en: "Allows a person to act for the company in certain matters, for as long as you say.",
    de: "Erlaubt einer Person, in bestimmten Angelegenheiten für die Firma zu handeln, solange Sie es festlegen.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    signer: "Aylin Berger",
    role: "Geschäftsführerin",
    person: "geboren am 14.06.1988",
    matters: [
      "den Mietvertrag für den Ausstellungsraum in der Uferstraße 48 in Linz unterschreiben",
      "die Schlüssel übernehmen und das Übergabeprotokoll unterschreiben",
      "Strom und Internet für diesen Raum anmelden",
    ],
    limits: "Verträge mit einer Laufzeit von mehr als zwölf Monaten und Zahlungen über 5.000 €.",
    from: "2026-04-01",
    until: "2026-06-30",
    passOn: false,
  },
  start: ({ language, today }) => ({ language, from: today }),
  component: ({ config }) => <Attorney {...config} />,
});

function Attorney(props: z.output<typeof config>) {
  const { signer, role, person, matters, limits, from, until, passOn } = props;
  const { record, own, t, day } = useAsset();
  const { accent } = useColors();
  const name = record?.contact?.name ?? "";
  const [first, last] = [from && day(from, "long"), until && day(until, "long")];
  const validity = t(
    `Die Vollmacht gilt ${first && `ab ${first} `}${last ? `bis ${last}` : "bis zum Widerruf"}. Sie darf ${passOn ? "" : "nicht "}an andere weitergegeben und kann jederzeit schriftlich widerrufen werden.`,
    `This power of attorney is valid ${first && `from ${first} `}until ${last || "it is revoked"}. It may ${passOn ? "" : "not "}be passed on to others and can be revoked in writing at any time.`,
  );
  const party = (label: string, title: string, lines: string[]) => (
    <Box together style={{ marginBottom: 16 }}>
      <Text style={{ color: GREY, marginBottom: 2 }}>{label}</Text>
      <Text style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.3, lineHeight: 1.3 }}>
        {title}
      </Text>
      <Text style={{ color: GREY }}>{lines.filter(Boolean).join(" · ")}</Text>
    </Box>
  );
  return (
    <Sheet title={t("Vollmacht", "Power of attorney")}>
      <Box
        style={{
          borderLeftWidth: 2.5,
          borderColor: accent,
          paddingLeft: 16,
          marginTop: 10,
          marginBottom: 6,
        }}
      >
        {party(t("Hiermit bevollmächtigt", "Hereby"), own.name, [
          ...own.address,
          own.registerNumber,
        ])}
        {party(t("Frau / Herrn", "authorises"), name || "………………………………", [
          person,
          ...(record?.contact?.address ?? []),
        ])}
        <Text style={{ color: GREY, marginBottom: 6 }}>
          {t(
            "im Namen der Firma Folgendes zu tun:",
            "to do the following on behalf of the company:",
          )}
        </Text>
        <Points items={matters} />
      </Box>
      {limits.trim() && (
        <P style={{ marginTop: 8 }}>{`**${t("Nicht umfasst:", "Not included:")}** ${limits}`}</P>
      )}
      <P>{validity}</P>
      <Signatures
        people={[
          { name: signer || own.name, role },
          {
            name: name || t("Bevollmächtigte Person", "Authorised person"),
            role: t("nimmt die Vollmacht an", "accepts this power of attorney"),
          },
        ]}
      />
      <Small style={{ marginTop: 14 }}>
        {t(
          "Für manche Geschäfte verlangt das Gesetz eine beglaubigte Unterschrift.",
          "For some matters, the law asks for a certified signature.",
        )}
      </Small>
    </Sheet>
  );
}
