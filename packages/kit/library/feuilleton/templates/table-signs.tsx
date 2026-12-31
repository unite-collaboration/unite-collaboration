import { Area, Canvas, Caption, Headline, type Tone, toneField } from "@unite/design";
import { Box, defineTemplate, group, line, list, mm, Path, Row, Svg, z } from "@unite/kit";

const sign = group(
  { en: "Card", de: "Karte" },
  {
    name: line({ en: "Name", de: "Name" }, { max: 40 }),
    below: line({ en: "Below it", de: "Darunter" }, { max: 50 }),
  },
);
type Sign = z.output<typeof sign>;

export default defineTemplate({
  name: { en: "Place cards", de: "Tischkarten" },
  description: {
    en: "Cards to fold and to put on a table, with the name on both sides, four on a sheet.",
    de: "Karten zum Falten und Aufstellen, mit dem Namen auf beiden Seiten, vier pro Bogen.",
  },
  records: ["meeting"],
  config: z.strictObject({
    tone: toneField(),
    event: line({ en: "Event", de: "Veranstaltung" }, { max: 40 }),
    signs: list({ en: "Cards", de: "Karten" }, sign, { max: 200 }),
  }),
  example: {
    tone: "red",
    event: "Ein Tag für den Hafen",
    signs: [
      { name: "Mira Sommer", below: "Hafen & Söhne" },
      { name: "Jonas Falk", below: "Hafen & Söhne" },
      { name: "Aylin Berger", below: "Studio Nordlicht" },
      { name: "Tisch 4", below: "Was passiert am Samstag?" },
    ],
  },
  start: ({ record }) => ({
    tone: "red",
    event: (record?.title ?? "").slice(0, 40),
    signs: (record?.people ?? [])
      .slice(0, 200)
      .map(({ name, role }) => ({ name: name.slice(0, 40), below: role.slice(0, 50) })),
  }),
  component: ({ config: { tone, event, signs } }) => {
    const sheets: Sign[][] = [];
    for (let at = 0; at < Math.max(1, signs.length); at += 4) sheets.push(signs.slice(at, at + 4));
    return sheets.map((sheet, index) => (
      <Canvas key={String(index)} tone="white" padding={0}>
        <Row style={{ flexWrap: "wrap", marginLeft: mm(10), marginTop: mm(18.5), width: mm(191) }}>
          {sheet.map((each, at) => (
            <Folded key={String(at)} {...each} event={event} tone={tone} />
          ))}
        </Row>
        <Marks />
      </Canvas>
    ));
  },
});

type Side = Sign & { event: string; tone: Tone };
/** The upper half stands on its head, so that both can be read once it is folded. */
const Folded = (side: Side) => (
  <Box style={{ width: mm(95), height: mm(130) }}>
    <Box style={{ transform: "rotate(180deg)" }}>
      <Face {...side} />
    </Box>
    <Face {...side} />
  </Box>
);
const Face = ({ name, below, event, tone }: Side) => (
  <Area tone="paper" style={{ width: mm(95), height: mm(65) }}>
    <Box style={{ flex: 1, paddingHorizontal: 22, justifyContent: "center" }}>
      <Headline size={name.length > 22 ? 24 : name.length > 12 ? 30 : 38}>{name}</Headline>
      <Caption size={11} style={{ marginTop: 6 }}>
        {below}
      </Caption>
    </Box>
    <Area tone={tone} style={{ height: 32, paddingHorizontal: 22, justifyContent: "center" }}>
      <Headline size={12}>{event}</Headline>
    </Area>
  </Area>
);

/** Lines at the edges where to cut, and dashed ones where to fold. */
function Marks() {
  const cuts = [10, 105, 200].map((x) => `M${x} 8v6M${x} 283v6`);
  const rows = [18.5, 148.5, 278.5].map((y) => `M2 ${y}h5M203 ${y}h5`);
  const paint = { stroke: "#000000", strokeWidth: 0.15, fill: "none" };
  return (
    <Svg viewBox="0 0 210 297" style={{ position: "absolute", width: "100%", height: "100%" }}>
      <Path d={[...cuts, ...rows].join("")} {...paint} />
      <Path d="M2 83.5h206M2 213.5h206" {...paint} strokeDasharray="1.5 1.5" />
    </Svg>
  );
}
