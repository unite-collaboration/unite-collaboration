import {
  Area,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  LABEL,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  Circle,
  defineTemplate,
  group,
  language,
  line,
  list,
  Path,
  Row,
  Svg,
  Text,
  text,
  z,
} from "@unite/kit";

const name = (max: number) => line({ en: "Name", de: "Name" }, { max });
const dish = group(
  { en: "Dish", de: "Gericht" },
  {
    name: name(24),
    text: line({ en: "What is in it", de: "Was drin ist" }, { max: 36 }),
    price: line({ en: "Price", de: "Preis" }, { max: 8 }),
    marks: line({ en: "Allergens, such as A, G", de: "Allergene, etwa A, G" }, { max: 9 }),
  },
);
const course = group(
  { en: "Course", de: "Gang" },
  { title: name(18), dishes: list({ en: "Dishes", de: "Gerichte" }, dish, { max: 5 }) },
);
const config = z.strictObject({
  language: language(),
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Title", de: "Titel" }, { max: 36 }),
  courses: list({ en: "Courses", de: "Gänge" }, course, { max: 4 }),
  note: text({ en: "At the end", de: "Ganz unten" }, { max: 220 }),
});

export default defineTemplate({
  name: { en: "Menu", de: "Speisekarte" },
  description: {
    en: "A menu in A4 with courses, prices and allergens, for a restaurant or a dinner.",
    de: "Eine Karte in A4 mit Gängen, Preisen und Allergenen, für ein Lokal oder ein Fest.",
  },
  records: [],
  config,
  example: {
    language: "de",
    tone: "ink",
    kicker: "Sommer 2026",
    title: "Heute am langen Tisch",
    courses: [
      {
        title: "Zuerst",
        dishes: [
          { name: "Gurkensuppe", text: "Dill, Joghurt, Schwarzbrot", price: "7,50", marks: "A, G" },
          { name: "Paradeiser vom Feld", text: "Zwiebel, Kernöl", price: "8,90", marks: "" },
        ],
      },
      {
        title: "Dann",
        dishes: [
          { name: "Forelle", text: "Erdäpfel, braune Butter", price: "21,00", marks: "D, G" },
          { name: "Eierschwammerl", text: "Semmelknödel, Rahm", price: "17,50", marks: "A, C, G" },
          { name: "Gefüllte Paprika", text: "Linsen, Minze", price: "15,80", marks: "L" },
        ],
      },
      {
        title: "Zum Schluss",
        dishes: [
          { name: "Marillenknödel", text: "Butterbrösel", price: "9,20", marks: "A, C, G" },
          { name: "Ein Stück Käse", text: "Birne, Nussbrot", price: "8,40", marks: "A, G, H" },
        ],
      },
      {
        title: "Dazu",
        dishes: [
          { name: "Grüner Veltliner", text: "Ein Achtel", price: "4,80", marks: "O" },
          { name: "Apfelsaft", text: "Naturtrüb, auch gespritzt", price: "3,60", marks: "" },
          { name: "Kaffee", text: "So, wie ihr ihn mögt", price: "3,20", marks: "" },
        ],
      },
    ],
    note: "Preise in Euro, inklusive aller Steuern. A Gluten, C Ei, D Fisch, G Milch, H Nüsse, L Sellerie, O Sulfite. Fragt uns, wir helfen gern weiter.",
  },
  start: ({ language }) => ({
    language,
    tone: "ink",
    title: language === "de" ? "Speisekarte" : "Menu",
  }),
  component: ({ config: { tone, kicker, title, courses, note } }) => {
    const middle = Math.ceil(courses.length / 2);
    // Few dishes are set larger, so that the page is not empty.
    const size = courses.every(({ dishes }) => dishes.length < 4) ? 17.5 : 12;
    return (
      <Canvas padding={0}>
        <Area tone={tone} style={{ height: 250, overflow: "hidden", marginBottom: 32 }}>
          <Plate />
          <Box style={{ height: 250, width: 390, paddingLeft: 48, paddingVertical: 38 }}>
            <Brand size={12} height={24} />
            <Box style={{ flex: 1 }} />
            <Kicker style={{ fontSize: 12 }}>{kicker}</Kicker>
            <Headline size={sizeFor(title, 46, 24)}>{title}</Headline>
          </Box>
        </Area>
        <Row style={{ paddingHorizontal: 48, gap: 36 }}>
          {[courses.slice(0, middle), courses.slice(middle)].map((half, side) => (
            <Box key={String(side)} style={{ flex: 1, gap: size * 1.9 }}>
              {half.map((each, index) => (
                <Course key={String(index)} {...each} size={size} />
              ))}
            </Box>
          ))}
        </Row>
        <Caption size={8.5} style={{ position: "absolute", left: 48, right: 48, bottom: 26 }}>
          {note}
        </Caption>
      </Canvas>
    );
  },
});

function Course({ title, dishes, size }: z.output<typeof course> & { size: number }) {
  const { accent, muted, ink } = useTone();
  return (
    <Box>
      <Headline size={size * 1.75} style={{ color: accent }}>
        {title}
      </Headline>
      <Box style={{ height: 2, backgroundColor: ink, marginTop: 4, marginBottom: 2 }} />
      {dishes.map(({ name, text: inside, price, marks }, index) => (
        <Row key={String(index)} style={{ gap: 12, paddingTop: size * 0.55 }}>
          <Box style={{ flex: 1, gap: 2 }}>
            <Text
              style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: size, lineHeight: 1.15 }}
            >
              {name}
            </Text>
            <Text style={{ fontSize: size * 0.8, lineHeight: 1.25, color: muted }}>{inside}</Text>
          </Box>
          <Box style={{ alignItems: "flex-end", gap: 3 }}>
            <Text style={{ fontFamily: LABEL, fontWeight: 700, fontSize: size * 0.85 }}>
              {price}
            </Text>
            <Caption size={7.5}>{marks}</Caption>
          </Box>
        </Row>
      ))}
    </Box>
  );
}

/** A plate that is half out of the picture, with a fork next to it. */
function Plate() {
  const { accent, soft, ink, ground } = useTone();
  const fork =
    "M20 40v52a11 11 0 0 0 8 10v108h7v-108a11 11 0 0 0 8 -10v-52h-4v46h-4v-46h-7v46h-4v-46z";
  return (
    <Svg
      viewBox="0 0 220 250"
      style={{ position: "absolute", right: -14, top: 0, width: 220, height: 250 }}
    >
      <Circle cx={160} cy={125} r={102} fill={ink} />
      <Circle cx={160} cy={125} r={78} fill={soft} />
      <Circle cx={160} cy={125} r={75} fill={ink} />
      <Path d="M160 125h54a54 54 0 0 1 -54 54z" fill={accent} />
      <Path d="M160 125v-54a54 54 0 0 0 -54 54z" fill={ground} />
      <Circle cx={182} cy={98} r={16} fill={accent} />
      <Path d={fork} fill={ink} />
    </Svg>
  );
}
