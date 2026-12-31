import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Kicker,
  Lead,
  Photo,
  Points,
  Rule,
  sizeFor,
  toneField,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  image,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const fact = group(
  { en: "Fact", de: "Angabe" },
  {
    label: line({ en: "What", de: "Was" }, { max: 24 }),
    value: line({ en: "Value", de: "Wert" }, { max: 30 }),
  },
);
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Name", de: "Name" }, { max: 40 }),
  lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 120 }),
  picture: image({ en: "Picture", de: "Bild" }),
  text: text({ en: "Description", de: "Beschreibung" }, { max: 480 }),
  points: list(
    { en: "What is good about it", de: "Was dafür spricht" },
    text({ en: "Point", de: "Punkt" }, { max: 90 }),
    { max: 5 },
  ),
  facts: list({ en: "Facts", de: "Daten" }, fact, { max: 7 }),
  price: line({ en: "Price", de: "Preis" }, { max: 16 }),
  priceNote: line({ en: "About the price", de: "Zum Preis" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Product sheet", de: "Produktblatt" },
  description: {
    en: "One page in A4 about a product: picture, description, facts and price.",
    de: "Eine Seite in A4 über ein Produkt: Bild, Beschreibung, Daten und Preis.",
  },
  records: ["document", "idea"],
  config,
  example: {
    language: "de",
    tone: "green",
    kicker: "Aus der Werkstatt",
    title: "Der Tisch am Fenster",
    lead: "Ein Platz für zwei, an dem niemand allein entscheiden muss.",
    picture: "",
    text: "Gebaut aus geölter Esche, mit einer Platte, die Kaffeeflecken verzeiht. Er steht frei oder an der Wand und lässt sich ohne Werkzeug zerlegen.\n\nJedes Stück ist ein wenig anders, weil auch jeder Baum es war.",
    points: [
      "In zehn Minuten aufgebaut",
      "Platte zum Tauschen, wenn sie genug erlebt hat",
      "Holz aus einem Umkreis von achtzig Kilometern",
    ],
    facts: [
      { label: "Maße", value: "90 × 70 × 74 cm" },
      { label: "Material", value: "Esche, geölt" },
      { label: "Gewicht", value: "14 kg" },
      { label: "Farben", value: "Natur, Schwarz" },
      { label: "Lieferzeit", value: "Vier Wochen" },
    ],
    price: "640 €",
    priceNote: "inkl. USt, Lieferung in Linz kostenlos",
  },
  start: ({ record, language }) => {
    const sections = sectionsOf(record?.text ?? []);
    const { product, need } = record?.fields ?? {};
    const words = sections.flatMap(({ paragraphs }) => paragraphs).join(" ");
    return {
      language,
      tone: "green",
      title: shorten(record?.title ?? "", 40),
      lead: shorten(String(product ?? ""), 120),
      text: [shorten(String(need ?? ""), 140), shorten(words, 330)].filter(Boolean).join("\n\n"),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      points: (sections.find(({ points }) => points.length)?.points ?? [])
        .slice(0, 5)
        .map((point) => shorten(point, 90)),
    };
  },
  component: ({ config }) => <Sheet {...config} />,
});

function Sheet({ tone, title, facts, price, ...props }: z.output<typeof config>) {
  const { own, t } = useAsset();
  const contact = [own.name, own.phone, own.email, own.website].filter(Boolean).join("\n");
  return (
    <Canvas tone="white" padding={0}>
      <Row>
        <Area tone={tone} style={{ width: 215, height: 841 }}>
          <Photo
            src={props.picture}
            seed={title}
            columns={5}
            rows={8}
            style={{ width: 215, height: 344 }}
          />
          <Box style={{ flex: 1, paddingHorizontal: 26, paddingTop: 28, paddingBottom: 34 }}>
            {facts.map(({ label, value }, index) => (
              <Box key={String(index)} style={{ marginBottom: 8 }}>
                <Caption size={8.5}>{label}</Caption>
                <Text style={{ fontSize: 12.5, lineHeight: 1.25, marginBottom: 6 }}>{value}</Text>
                <Rule />
              </Box>
            ))}
            <Box style={{ flex: 1 }} />
            <Caption size={8.5}>{contact}</Caption>
          </Box>
        </Area>
        <Box style={{ width: 380, height: 841, padding: 38 }}>
          <Brand size={11} height={24} />
          <Box style={{ height: 44 }} />
          <Kicker style={{ fontSize: 11 }}>{props.kicker}</Kicker>
          <Headline size={sizeFor(title, 44, 26)}>{title}</Headline>
          <Lead size={17} style={{ marginTop: 14 }}>
            {props.lead}
          </Lead>
          <Box style={{ height: 18 }} />
          <Body size={props.text.length > 300 ? 12 : 13}>{props.text}</Body>
          <Box style={{ marginTop: 22 }}>
            <Points items={props.points} size={12} numbered gap={6} />
          </Box>
          <Box style={{ flex: 1 }} />
          {price !== "" && (
            <Box>
              <Rule thick style={{ marginBottom: 12 }} />
              <Kicker>{t("Preis", "Price")}</Kicker>
              <Headline size={price.length > 9 ? 32 : 52}>{price}</Headline>
              <Caption size={9.5} style={{ marginTop: 4 }}>
                {props.priceNote}
              </Caption>
            </Box>
          )}
        </Box>
      </Row>
    </Canvas>
  );
}
