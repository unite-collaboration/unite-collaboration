import { Blank, Columns, GREY, Letter, Note, P, Points, Table } from "@unite/design";
import { Box, day, defineTemplate, line, Rect, Svg, Text, text, useAsset, z } from "@unite/kit";

const config = z.strictObject({
  number: line({ en: "Number", de: "Nummer" }, { max: 30 }),
  day: day({ en: "Delivered on", de: "Geliefert am" }),
  by: line({ en: "Delivered by", de: "Geliefert von" }, { max: 24 }),
  packages: line({ en: "Packages", de: "Pakete" }, { max: 24 }),
  place: text(
    { en: "Deliver to", de: "Lieferadresse" },
    { max: 200, hint: { en: "Only if it is another address", de: "Nur wenn sie anders ist" } },
  ),
  missing: text({ en: "Still to come", de: "Wird nachgeliefert" }, { max: 400 }),
});

export default defineTemplate({
  name: { en: "Delivery note", de: "Lieferschein" },
  description: {
    en: "What was delivered, without prices, to check off and to sign on receipt.",
    de: "Was geliefert wurde, ohne Preise, zum Abhaken und Unterschreiben beim Empfang.",
  },
  records: ["invoice", "proposal"],
  needsRecord: true,
  config,
  example: {
    number: "L-2026-017",
    day: "2026-03-27",
    by: "Jonas Falk",
    packages: "2 Schachteln, 6,4 kg",
    place: "Hafen & Söhne, Lager\nUferstraße 52, Tor 3\n4020 Linz",
    missing: "",
  },
  start: ({ today }) => ({ day: today }),
  component: ({ config }) => <Delivery {...config} />,
});

const Check = () => (
  <Svg viewBox="0 0 20 20" width={12} height={12} style={{ marginLeft: "auto" }}>
    <Rect
      x={1}
      y={1}
      width={18}
      height={18}
      rx={3}
      fill="none"
      stroke="#9a9aa4"
      strokeWidth={1.4}
    />
  </Svg>
);

function Delivery({ by, packages, place, missing, ...props }: z.output<typeof config>) {
  const { record, t, day, number } = useAsset();
  const [invoice, proposal] = [record?.invoice, record?.proposal];
  const order = invoice ?? proposal;
  if (!order) return null;
  // What comes again and again is nothing that arrives in a box.
  const items =
    invoice?.items ?? proposal?.groups.find(({ rhythm }) => rhythm === "once")?.items ?? [];
  return (
    <Letter
      title={[t("Lieferschein", "Delivery note"), props.number].filter(Boolean).join(" ")}
      subtitle={record?.title ?? ""}
      to={order.buyer}
      facts={[
        [t("Geliefert am", "Delivered on"), props.day && day(props.day)],
        [t("Geliefert von", "Delivered by"), by],
        [t("Pakete", "Packages"), packages],
        [invoice ? t("Zu Rechnung", "For invoice") : t("Zu Angebot", "For proposal"), order.number],
        [t("Ihre Referenz", "Your reference"), invoice?.reference],
      ]}
    >
      {place.trim() && <Note title={t("Lieferadresse", "Deliver to")}>{place}</Note>}
      <Table
        columns={[
          { title: t("Pos.", "No."), width: 22 },
          { title: t("Beschreibung", "Description") },
          { title: t("Menge", "Quantity"), width: 90, align: "right" },
          { title: t("Erhalten", "Received"), width: 60, align: "right" },
        ]}
        rows={items.map((item, index) => [
          String(index + 1),
          <Box key="title">
            <Text style={{ fontWeight: 600, fontSize: 9 }}>{item.title}</Text>
            {item.description.trim() && (
              <Text style={{ fontSize: 8.3, color: GREY }}>{item.description.trim()}</Text>
            )}
          </Box>,
          [number(item.quantity), item.unit].filter(Boolean).join(" "),
          <Check key="check" />,
        ])}
      />
      {missing.trim() && (
        <Note tone="waiting" title={t("Wird nachgeliefert", "Still to come")}>
          {missing}
        </Note>
      )}
      <Box together style={{ marginTop: 14 }}>
        <P>
          {t(
            "Bitte prüfen Sie die Lieferung gleich beim Empfang.",
            "Please check the delivery as soon as you receive it.",
          )}
        </P>
        <Points
          kind="check"
          items={[
            t(
              "Vollständig und ohne sichtbare Schäden erhalten",
              "Received complete and without visible damage",
            ),
            t(
              "Es fehlt etwas oder ist beschädigt, und zwar:",
              "Something is missing or damaged, namely:",
            ),
          ]}
        />
        <Blank label="" lines={1} />
        <Columns gap={24}>
          <Blank label={t("Datum", "Date")} />
          <Blank label={t("Name in Blockschrift", "Name in capitals")} />
          <Blank label={t("Unterschrift", "Signature")} />
        </Columns>
      </Box>
    </Letter>
  );
}
