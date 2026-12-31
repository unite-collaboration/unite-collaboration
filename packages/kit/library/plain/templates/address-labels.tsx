import { GREY, INK } from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  flag,
  list,
  mm,
  number,
  Page,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

/** In millimetres, as they are on the sheets most shops have. */
const sheets = {
  small: { width: 63.5, height: 38.1, across: 3, down: 7, left: 7.2, top: 15.15, gap: 2.5 },
  middle: { width: 70, height: 37, across: 3, down: 8, left: 0, top: 0.5, gap: 0 },
  large: { width: 99.1, height: 38.1, across: 2, down: 7, left: 4.65, top: 15.15, gap: 2.5 },
};
const config = z.strictObject({
  sheet: choice(
    { en: "Labels", de: "Etiketten" },
    {
      small: { en: "63.5 × 38.1 mm, 21 on a sheet", de: "63,5 × 38,1 mm, 21 pro Blatt" },
      middle: { en: "70 × 37 mm, 24 on a sheet", de: "70 × 37 mm, 24 pro Blatt" },
      large: { en: "99.1 × 38.1 mm, 14 on a sheet", de: "99,1 × 38,1 mm, 14 pro Blatt" },
    },
  ),
  addresses: list(
    { en: "Addresses", de: "Anschriften" },
    text({ en: "Address", de: "Anschrift" }, { max: 110 }),
    { max: 200, hint: { en: "Up to five lines each", de: "Bis zu fünf Zeilen" } },
  ),
  copies: number({ en: "How many of each", de: "Wie oft jede" }, { min: 1, max: 10 }),
  used: number(
    { en: "Labels already used", de: "Schon verbrauchte Etiketten" },
    {
      min: 0,
      max: 23,
      hint: { en: "At the beginning of the first sheet", de: "Am Anfang des ersten Blatts" },
    },
  ),
  sender: flag({ en: "With the own address", de: "Mit dem eigenen Absender" }),
  frames: flag(
    { en: "Lines to cut along", de: "Linien zum Ausschneiden" },
    { hint: { en: "For plain paper", de: "Für normales Papier" } },
  ),
});

export default defineTemplate({
  name: { en: "Address labels", de: "Adressetiketten" },
  description: {
    en: "Addresses for sheets of labels, or for plain paper to cut. Print it at 100%.",
    de: "Anschriften für Etikettenbögen oder zum Ausschneiden. Beim Drucken 100 % einstellen.",
  },
  records: ["company"],
  config,
  example: {
    sheet: "small",
    addresses: [
      "Hafen & Söhne OG\nz. H. Mira Sommer\nUferstraße 48\n4020 Linz",
      "Hafen & Söhne OG\nz. H. Jonas Falk\nUferstraße 48\n4020 Linz",
      "Hafen & Söhne, Lager\nUferstraße 52, Tor 3\n4020 Linz",
      "Studio Nordlicht GmbH\nAylin Berger\nLindengasse 12\n1070 Wien",
    ],
    copies: 3,
    used: 0,
    sender: true,
    frames: true,
  },
  start: ({ record, language }) => {
    const company = record?.company;
    const label = (person = "") =>
      [
        company?.name,
        person && `${language === "de" ? "z. H." : "Attn."} ${person}`,
        ...(company?.address ?? []),
      ]
        .filter(Boolean)
        .join("\n");
    const all = company ? [label(), ...record.people.map(({ name }) => label(name))] : [];
    return {
      sheet: "small",
      addresses: all.filter((each) => each.length <= 110),
      copies: 1,
      used: 0,
      sender: true,
    };
  },
  component: ({ config }) => <Labels {...config} />,
});

function Labels({ sheet, addresses, copies, used, sender, frames }: z.output<typeof config>) {
  const { own } = useAsset();
  const { width, height, across, down, left, top, gap } = sheets[sheet];
  const each = across * down;
  const labels = [
    ...Array.from({ length: Math.floor(used) }, () => ""),
    ...addresses
      .filter((address) => address.trim())
      .flatMap((address) => Array.from({ length: Math.floor(copies) }, () => address)),
  ];
  const from = [own.name, ...own.address].filter(Boolean).join(" · ");
  return Array.from({ length: Math.max(1, Math.ceil(labels.length / each)) }, (_, page) => (
    <Page key={String(page)} single style={{ color: INK, fontSize: 9.5, lineHeight: 1.35 }}>
      {labels.slice(page * each, (page + 1) * each).map(
        (address, index) =>
          address && (
            <Box
              key={String(index)}
              style={{
                position: "absolute",
                left: mm(left + (index % across) * (width + gap)),
                top: mm(top + Math.floor(index / across) * height),
                width: mm(width),
                height: mm(height),
                paddingHorizontal: mm(6),
                justifyContent: "center",
                ...(frames && { borderWidth: 0.4, borderColor: "#b8b8c0", borderStyle: "dashed" }),
              }}
            >
              {sender && (
                <Text style={{ maxLines: 2, fontSize: 5.8, color: GREY, marginBottom: 4 }}>
                  {from}
                </Text>
              )}
              <Text style={{ maxLines: 5 }}>{address.trim()}</Text>
            </Box>
          ),
      )}
    </Page>
  ));
}
