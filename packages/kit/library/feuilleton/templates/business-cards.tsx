import {
  Area,
  Brand,
  Canvas,
  Caption,
  Headline,
  Pattern,
  type Tone,
  toneField,
} from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  line,
  list,
  mm,
  Path,
  Row,
  Svg,
  useAsset,
  z,
} from "@unite/kit";
import type { ReactNode } from "react";

const person = group(
  { en: "Person", de: "Person" },
  {
    name: line({ en: "Name", de: "Name" }, { max: 36 }),
    role: line({ en: "Role", de: "Rolle" }, { max: 44 }),
    email: line({ en: "Email", de: "E-Mail" }, { max: 40 }),
    phone: line({ en: "Phone", de: "Telefon" }, { max: 24 }),
  },
);
type Person = z.output<typeof person>;

export default defineTemplate({
  name: { en: "Business cards", de: "Visitenkarten" },
  description: {
    en: "Cards of 85 × 55 mm: ten on a sheet with crop marks, or one on each page for a print shop.",
    de: "Karten in 85 × 55 mm: zehn auf einem Bogen mit Schnittmarken oder eine pro Seite für die Druckerei.",
  },
  records: [],
  config: z.strictObject({
    tone: toneField(),
    paper: choice(
      { en: "Paper", de: "Papier" },
      {
        sheet: { en: "Ten on A4", de: "Zehn auf A4" },
        single: { en: "One on each page", de: "Eine pro Seite" },
      },
    ),
    people: list({ en: "People", de: "Menschen" }, person, { max: 20 }),
    claim: line({ en: "On the back", de: "Auf der Rückseite" }, { max: 40 }),
  }),
  example: {
    tone: "red",
    paper: "sheet",
    people: [
      {
        name: "Aylin Berger",
        role: "Gespräche und Gestaltung",
        email: "aylin@nordlicht.example",
        phone: "+43 660 765 43 21",
      },
    ],
    claim: "Wir hören zu.",
  },
  start: { tone: "red", paper: "sheet" },
  component: ({ config: { tone, paper, people, claim } }) =>
    (people.length ? people : [{ name: "", role: "", email: "", phone: "" }]).flatMap(
      (person, index) => {
        const sides = [<Front key="front" {...person} />, <Back key="back" {...{ tone, claim }} />];
        return sides.map((side, at) =>
          paper === "sheet" ? (
            <Sheet key={`${index}-${at}`} tone={at ? tone : "paper"}>
              {side}
            </Sheet>
          ) : (
            <Canvas
              key={`${index}-${at}`}
              size={{ width: 85, height: 55 }}
              tone={at ? tone : "paper"}
              padding={0}
            >
              {side}
            </Canvas>
          ),
        );
      },
    ),
});

const card = { width: mm(85), height: mm(55) - 0.01, padding: 17 };
function Front({ name, role, email, phone }: Person) {
  const { own } = useAsset();
  const [left, right] = [
    [phone || own.phone, email || own.email, own.website],
    [...own.address.slice(0, 3)],
  ].map((lines) => lines.filter(Boolean).join("\n"));
  return (
    <Box style={card}>
      <Brand size={8.5} height={18} />
      <Box style={{ flex: 1 }} />
      <Headline size={name.length > 22 ? 14 : 18}>{name}</Headline>
      <Caption size={7.5}>{role}</Caption>
      <Row style={{ gap: 12, marginTop: 10, alignItems: "flex-end" }}>
        <Caption size={7} style={{ flex: 1.7 }}>
          {left ?? ""}
        </Caption>
        <Caption size={7} style={{ flex: 1 }}>
          {right ?? ""}
        </Caption>
      </Row>
    </Box>
  );
}
function Back({ tone, claim }: { tone: Tone; claim: string }) {
  const { own } = useAsset();
  return (
    <Area tone={tone} style={{ ...card, justifyContent: "flex-end" }}>
      <Pattern
        seed={own.name}
        columns={5}
        rows={2}
        style={{ position: "absolute", right: 17, top: 17, width: 110, height: 44 }}
      />
      <Headline size={claim.length > 20 ? 18 : 25}>{claim}</Headline>
    </Area>
  );
}

/** Ten times the same, with 3 mm of colour around them, so that no white is left where somebody cuts. */
function Sheet({ tone, children }: { tone: Tone; children: ReactNode }) {
  const across = [20, 105, 190].map((x) => `M${x} 1.5v5M${x} 290.5v5`);
  const down = Array.from(
    { length: 6 },
    (_, row) => `M10 ${11 + row * 55}h5M195 ${11 + row * 55}h5`,
  );
  return (
    <Canvas tone="white" padding={0}>
      <Area
        tone={tone}
        style={{ position: "absolute", left: mm(17), top: mm(8), width: mm(176), height: mm(281) }}
      />
      <Svg viewBox="0 0 210 297" style={{ position: "absolute", width: "100%", height: "100%" }}>
        <Path d={[...across, ...down].join("")} stroke="#000000" strokeWidth={0.1} fill="none" />
      </Svg>
      <Row style={{ flexWrap: "wrap", marginLeft: mm(20), marginTop: mm(11), width: mm(170.1) }}>
        {Array.from({ length: 10 }, (_, index) => (
          <Box key={String(index)}>{children}</Box>
        ))}
      </Row>
    </Canvas>
  );
}
