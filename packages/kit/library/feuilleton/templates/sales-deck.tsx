import { Deck, slides, slidesFrom } from "@unite/design";
import {
  defineTemplate,
  formatDay,
  formatMoney,
  language,
  sectionsOf,
  shorten,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Sales deck", de: "Verkaufspräsentation" },
  description: {
    en: "Slides for a meeting with a customer: where they stand, what you offer, how it goes and what it costs.",
    de: "Folien für den Termin beim Kunden: wo er steht, was ihr anbietet, wie es abläuft und was es kostet.",
  },
  records: ["opportunity", "proposal", "company"],
  config: z.strictObject({ language: language(), slides: slides() }),
  example: {
    language: "de",
    slides: [
      {
        layout: "cover",
        kicker: "Für Hafen & Söhne",
        title: "Fragen, was am Hafen fehlt",
        lead: "Ein Vorschlag für 24 Gespräche, zwei Workshops und eine klare Entscheidung.",
        picture: "",
        tone: "blue",
      },
      {
        layout: "points",
        kicker: "Was ihr uns erzählt habt",
        title: "Der Laden läuft. Aber anders als früher.",
        points: [
          "Neue Gesichter kommen, viele davon nur einmal",
          "Am Samstag stehen Leute vor verschlossener Tür",
          "Im Team gibt es drei Meinungen, woran es liegt",
        ],
        numbered: "dash",
      },
      {
        layout: "statement",
        kicker: "Worum es geht",
        words: "Ihr braucht keine neue Werbung. Ihr braucht eine Antwort.",
        tone: "red",
      },
      {
        layout: "columns",
        kicker: "Unser Vorschlag",
        title: "Drei Schritte, sechs Wochen",
        columns: [
          { title: "Zuhören", text: "24 Gespräche direkt im Laden, an verschiedenen Tagen." },
          { title: "Ordnen", text: "Zwei Workshops, in denen ihr selbst die Schlüsse zieht." },
          {
            title: "Ändern",
            text: "Drei Dinge, die ihr sofort tun könnt. Und jemand, der nachfragt.",
          },
        ],
      },
      {
        layout: "numbers",
        kicker: "Was es bringt",
        title: "Eine Beratung verändert alles",
        numbers: [
          { value: "3×", label: "so oft kommt wieder, wer beraten wurde" },
          { value: "24", label: "Gespräche reichen für ein klares Bild" },
        ],
        source: "Erfahrung aus unseren letzten elf Befragungen",
      },
      {
        layout: "picture",
        kicker: "Wie das aussieht",
        title: "Zwei Stühle am Fenster",
        text: "Wir sitzen dort, wo eure Kundschaft ist. Zwanzig Minuten, ein Kaffee, keine Kreuzchen. Danach wisst ihr nicht nur, was jemand gekauft hat, sondern auch warum.",
        picture: "",
        side: "left",
      },
      {
        layout: "quote",
        words: "Wir dachten, es sind die Preise. Nach zwei Tagen wussten wir es besser.",
        name: "Jonas Falk, Produktmanagement",
        picture: "",
        tone: "green",
      },
      {
        layout: "numbers",
        kicker: "Was es kostet",
        title: "Einmal fragen, sechs Monate begleiten",
        numbers: [
          { value: "4.800 €", label: "Befragung, pauschal" },
          { value: "2.400 €", label: "Zwei Tage Workshop" },
          { value: "450 €", label: "Begleitung im Monat, wenn ihr mögt" },
          { value: "0 €", label: "Erstes Gespräch, auch wenn nichts daraus wird" },
        ],
        source: "Alle Preise ohne Umsatzsteuer, gültig bis 16. März 2026",
      },
      {
        layout: "points",
        kicker: "Wie es weitergeht",
        title: "Morgen könnte es losgehen",
        points: [
          "Ihr sagt Ja, und wir schicken den Leitfaden",
          "Wir wählen gemeinsam vier Tage im März",
          "Ende April liegen die Antworten auf dem Tisch",
        ],
        numbered: "number",
      },
      {
        layout: "people",
        kicker: "Eure Ansprechpartner",
        title: "Wer sich darum kümmert",
        people: [
          { name: "Aylin Berger", role: "Leitung der Befragung", picture: "" },
          { name: "Jonas Falk", role: "Workshops", picture: "" },
        ],
      },
    ],
  },
  start: ({ record, own, language }) => {
    const t = (de: string, en: string) => (language === "de" ? de : en);
    const proposal = record?.proposal;
    const customer = proposal?.buyer.name ?? record?.company?.name ?? "";
    const services = proposal?.groups.flatMap(({ items }) => items) ?? [];
    const per = {
      once: t("einmalig", "once"),
      monthly: t("im Monat", "a month"),
      quarterly: t("im Quartal", "a quarter"),
      yearly: t("im Jahr", "a year"),
    };
    const isCompany = record?.type === "company";
    return {
      language,
      slides: [
        {
          layout: "cover",
          kicker: shorten(customer && t(`Für ${customer}`, `For ${customer}`), 50),
          title: isCompany
            ? t("Was wir für euch tun können", "What we can do for you")
            : shorten(record?.title || t("Unser Vorschlag", "What we suggest"), 80),
          lead: "",
          picture: "",
          tone: "blue",
        },
        {
          layout: "points",
          kicker: t("Ausgangslage", "Where you stand"),
          title: t("Was wir verstanden haben", "What we have understood"),
          points: [shorten(String(record?.fields.trigger ?? ""), 170)].filter(Boolean),
          numbered: "dash",
        },
        ...slidesFrom("", record ? sectionsOf(record.text) : [], language).slice(1, -1),
        {
          layout: "columns",
          kicker: t("Unser Vorschlag", "What we suggest"),
          title: t("So gehen wir vor", "How we go about it"),
          columns: services.length
            ? services.slice(0, 4).map(({ title, description }) => ({
                title: shorten(title, 40),
                text: shorten(description, 260),
              }))
            : [t("Zuerst", "First"), t("Dann", "Then"), t("Zuletzt", "Finally")].map((title) => ({
                title,
                text: "",
              })),
        },
        {
          layout: "points",
          kicker: t("Was es kostet", "What it costs"),
          title: t("Eure Investition", "Your investment"),
          points: (proposal?.groups ?? []).map(
            ({ rhythm, net }) =>
              `**${formatMoney(net, language, proposal?.currency)}** ${per[rhythm]}${proposal?.hasTax ? t(", ohne Umsatzsteuer", ", without VAT") : ""}`,
          ),
          numbered: "dash",
        },
        {
          layout: "points",
          kicker: t("Wie es weitergeht", "What comes next"),
          title: proposal?.validUntil
            ? t(
                `Gültig bis ${formatDay(proposal.validUntil, "de", "long")}`,
                `Valid until ${formatDay(proposal.validUntil, "en", "long")}`,
              )
            : t("Die nächsten drei Schritte", "The next three steps"),
          points: [],
          numbered: "number",
        },
        {
          layout: "statement",
          kicker: own.name.slice(0, 50),
          words: t("Reden wir darüber.", "Let us talk about it."),
          tone: "red",
        },
      ],
    };
  },
  component: ({ config }) => <Deck slides={config.slides} />,
});
