import { Items, Letter, Note, P, Sums } from "@unite/design";
import {
  day,
  defineTemplate,
  flag,
  group,
  language,
  line,
  list,
  money,
  number,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  day: day({ en: "Date", de: "Datum" }),
  validUntil: day({ en: "Valid until", de: "Gültig bis" }),
  intro: text({ en: "At the beginning", de: "Zu Beginn" }, { max: 800 }),
  items: list(
    { en: "Items", de: "Positionen" },
    group(
      { en: "Item", de: "Position" },
      {
        title: line({ en: "Title", de: "Titel" }, { max: 90 }),
        description: line({ en: "Description", de: "Beschreibung" }, { max: 160 }),
        quantity: number({ en: "Quantity", de: "Menge" }, { min: 0, max: 100_000 }),
        unit: line({ en: "Unit", de: "Einheit" }, { max: 12 }),
        price: money({ en: "Net price per unit", de: "Einzelpreis netto" }),
      },
    ),
    { max: 30 },
  ),
  taxRate: number({ en: "VAT in percent", de: "USt in Prozent" }, { min: 0, max: 100 }),
  binding: flag({ en: "Binding", de: "Verbindlich" }),
  notes: text(
    { en: "Not included, and other notes", de: "Nicht enthalten und Hinweise" },
    { max: 800 },
  ),
});

export default defineTemplate({
  name: { en: "Cost estimate", de: "Kostenvoranschlag" },
  description: {
    en: "A quick estimate of what something will cost, before there is a proposal.",
    de: "Eine rasche Schätzung, was etwas kosten wird, bevor es ein Angebot gibt.",
  },
  records: ["opportunity"],
  config,
  example: {
    language: "de",
    day: "2026-02-04",
    validUntil: "2026-03-04",
    intro:
      "Guten Tag Frau Sommer,\n\ndanke für das Telefonat. So viel kostet die Befragung nach dem, was wir bis jetzt wissen:",
    items: [
      { title: "Leitfaden", description: "Mit Testgespräch", quantity: 1, unit: "", price: 64_000 },
      {
        title: "Interviews",
        description: "Je 20 Minuten",
        quantity: 24,
        unit: "Stk.",
        price: 12_000,
      },
      {
        title: "Auswertung",
        description: "Mit Empfehlungen",
        quantity: 12,
        unit: "h",
        price: 9_500,
      },
    ],
    taxRate: 20,
    binding: false,
    notes: "Fahrten außerhalb von Linz und Geschenke für die Befragten sind nicht enthalten.",
  },
  start: ({ record, language, today }) => {
    const amount = Number(record?.fields.amount) || 0;
    const item = { title: record?.title.slice(0, 90) ?? "", description: "", unit: "" };
    return {
      language,
      day: today,
      items: record ? [{ ...item, quantity: 1, price: Math.round(amount) }] : [],
      taxRate: 20,
    };
  },
  component: ({ config }) => <Estimate {...config} />,
});

function Estimate({ intro, taxRate, binding, notes, ...props }: z.output<typeof config>) {
  const { record, t, day } = useAsset();
  const to = record?.company ?? record?.contact;
  const items = props.items.map(({ price, ...item }) => ({
    ...item,
    unitPrice: price,
    taxRate,
    net: Math.round(item.quantity * price),
  }));
  const net = items.reduce((sum, item) => sum + item.net, 0);
  const tax = Math.round((net * taxRate) / 100);
  const sums = { discount: 0, discountPercent: 0, net, taxes: [{ rate: taxRate, net, tax }] };
  const look = { hasTax: taxRate > 0, currency: "EUR" };
  return (
    <Letter
      title={t("Kostenvoranschlag", "Cost estimate")}
      subtitle={record?.title ?? ""}
      to={to ? { name: to.name, person: record?.contact?.name ?? "", address: to.address } : null}
      facts={[
        [t("Datum", "Date"), props.day && day(props.day)],
        [t("Gültig bis", "Valid until"), props.validUntil && day(props.validUntil)],
      ]}
    >
      <P>{intro}</P>
      {items.length > 0 && (
        <Items
          items={items}
          {...look}
          sums={
            <Sums
              sums={{ ...sums, gross: net + tax }}
              title={t("Voraussichtliche Kosten", "Estimated cost")}
              {...look}
            />
          }
        />
      )}
      <Note title={binding ? t("Verbindlich", "Binding") : t("Unverbindlich", "Not binding")}>
        {binding
          ? t(
              "Für die genannten Leistungen verrechnen wir nicht mehr als diesen Betrag.",
              "We will not charge more than this for what is listed here.",
            )
          : t(
              "Das ist eine Schätzung. Zeigt sich, dass es deutlich mehr wird, sagen wir Ihnen das sofort und machen erst weiter, wenn Sie zustimmen.",
              "This is an estimate. If it turns out to be considerably more, we tell you at once and go on only if you agree.",
            )}
      </Note>
      <P>{notes}</P>
    </Letter>
  );
}
