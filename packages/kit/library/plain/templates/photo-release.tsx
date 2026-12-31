import {
  Blank,
  Columns,
  Heading,
  Note,
  P,
  Picture,
  Points,
  Sheet,
  Signatures,
} from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  image,
  language,
  line,
  list,
  money,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  occasion: line({ en: "Occasion", de: "Anlass" }, { max: 90 }),
  day: day({ en: "Taken on", de: "Aufgenommen am" }),
  place: line({ en: "Place", de: "Ort" }, { max: 60 }),
  photographer: line({ en: "Taken by", de: "Aufgenommen von" }, { max: 60 }),
  picture: image({ en: "One of the pictures", de: "Eines der Bilder" }),
  uses: list(
    { en: "Where they may be shown", de: "Wo sie gezeigt werden dürfen" },
    line({ en: "Place", de: "Ort" }, { max: 90 }),
    { max: 10 },
  ),
  purpose: text({ en: "What for", de: "Wofür" }, { max: 400 }),
  until: day({ en: "Allowed until", de: "Erlaubt bis" }),
  fee: money({ en: "Fee", de: "Honorar" }),
  minor: flag({ en: "The person is a minor", de: "Die Person ist minderjährig" }),
});

export default defineTemplate({
  name: { en: "Photo release", de: "Fotofreigabe" },
  description: {
    en: "Somebody agrees that pictures of them are shown, and ticks where.",
    de: "Jemand stimmt zu, dass Bilder von ihr oder ihm gezeigt werden, und kreuzt an, wo.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    occasion: "Workshop am Hafen",
    day: "2026-04-10",
    place: "Uferstraße 48, Linz",
    photographer: "Jonas Falk",
    picture: "",
    uses: ["Website und Newsletter", "Soziale Medien", "Gedruckte Unterlagen", "Presse"],
    purpose: "Wir möchten zeigen, wie wir arbeiten. Mit den Bildern werben wir nicht für Produkte.",
    until: "2029-04-10",
    fee: 0,
    minor: false,
  },
  start: ({ language, today }) => ({
    language,
    day: today,
    uses:
      language === "de"
        ? ["Website", "Soziale Medien", "Drucksachen", "Presse"]
        : ["Website", "Social media", "Print", "Press"],
    fee: 0,
  }),
  component: ({ config }) => <Release {...config} />,
});

function Release(props: z.output<typeof config>) {
  const { occasion, purpose, picture, uses, until, fee, minor } = props;
  const { record, own, t, day, money } = useAsset();
  const contact = record?.contact;
  const paid = fee > 0 && money(fee);
  const end = until && day(until, "long");
  const rules = t(
    `Ich bekomme dafür ${paid || "kein Honorar"}.
Die Zustimmung ist freiwillig und gilt${end ? ` bis ${end}` : ", bis ich sie widerrufe"}. Was ich nicht ankreuze, ist nicht erlaubt.
Ich kann sie jederzeit für die Zukunft widerrufen${own.email && `: ${own.email}`}. Schon Gedrucktes muss nicht eingezogen werden.
Die Bilder werden nicht so verändert, dass sie einen falschen Eindruck von mir geben.`,
    `I receive ${paid || "no fee"} for it.
My consent is voluntary and valid until ${end || "I withdraw it"}. Whatever I do not tick is not allowed.
I can withdraw it for the future at any time${own.email && `: ${own.email}`}. What is printed already does not have to be recalled.
The pictures are not changed in a way that gives a false impression of me.`,
  );
  const half = Math.ceil(uses.length / 2);
  return (
    <Sheet
      kicker={t("Fotofreigabe", "Photo release")}
      title={occasion || t("Bilder von mir", "Pictures of me")}
      facts={[
        [t("Aufgenommen am", "Taken on"), props.day && day(props.day, "long")],
        [t("Ort", "Place"), props.place],
        [t("Aufgenommen von", "Taken by"), props.photographer],
      ]}
    >
      <Columns gap={24}>
        <Blank label={t("Name", "Name")} value={contact?.name ?? ""} />
        <Blank
          label={t("E-Mail oder Telefon", "Email or phone")}
          value={contact?.email || contact?.phone || ""}
        />
      </Columns>
      <Picture src={picture} height={180} />
      <P>{purpose}</P>
      {uses.some(Boolean) && (
        <Box together>
          <Heading level={2}>
            {t(
              `${own.name} darf Bilder, auf denen ich zu sehen bin, hier zeigen:`,
              `${own.name} may show pictures of me here:`,
            )}
          </Heading>
          <Columns gap={24}>
            <Points kind="check" items={uses.slice(0, half)} />
            <Points kind="check" items={uses.slice(half)} />
          </Columns>
          <Heading level={2}>{t("Mein Name", "My name")}</Heading>
          <Columns gap={24}>
            <Points kind="check" items={[t("darf dabeistehen", "may be shown with them")]} />
            <Points
              kind="check"
              items={[t("soll nicht dabeistehen", "must not be shown with them")]}
            />
          </Columns>
        </Box>
      )}
      <Note title={t("Was dabei gilt", "What applies")}>
        <Points items={rules.split("\n")} />
      </Note>
      <Signatures
        people={[
          { name: contact?.name || t("Abgebildete Person", "Person in the pictures") },
          ...(minor ? [{ name: t("Erziehungsberechtigte Person", "Parent or guardian") }] : []),
        ]}
      />
    </Sheet>
  );
}
