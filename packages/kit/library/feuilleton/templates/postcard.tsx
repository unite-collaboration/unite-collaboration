import {
  Area,
  Body,
  Brand,
  Canvas,
  Caption,
  Headline,
  Photo,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import { Box, defineTemplate, image, line, Row, Text, text, z } from "@unite/kit";

const config = z.strictObject({
  tone: toneField(),
  picture: image({ en: "Picture", de: "Bild" }),
  title: line({ en: "On the picture", de: "Auf dem Bild" }, { max: 40 }),
  text: text({ en: "Text", de: "Text" }, { max: 420 }),
  to: text(
    { en: "Address", de: "Adresse" },
    { max: 140, hint: { en: "A line for each part", de: "Für jeden Teil eine Zeile" } },
  ),
  caption: line({ en: "What is on the picture", de: "Was auf dem Bild ist" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Postcard", de: "Postkarte" },
  description: {
    en: "A postcard of 148 × 105 mm with a picture in front, and words, address and stamp on the back.",
    de: "Eine Postkarte in 148 × 105 mm: vorne ein Bild, hinten Worte, Adresse und Briefmarke.",
  },
  records: ["contact"],
  config,
  example: {
    tone: "blue",
    picture: "",
    title: "Grüße vom Hafen",
    text: "Liebe Mira,\n\nder Tisch am Fenster steht, die ersten haben schon Platz genommen. Eine Dame ist zwei Stunden geblieben und hat nichts gekauft. Morgen kommt sie wieder.\n\nBis bald in Linz!\nAylin",
    to: "Mira Sommer\nHafen & Söhne OG\nUferstraße 48\n4020 Linz",
    caption: "Hafen Linz, sehr frei gezeichnet",
  },
  start: ({ record }) => ({
    tone: "blue",
    to: [record?.contact?.name, record?.company?.name, ...(record?.contact?.address ?? [])]
      .filter(Boolean)
      .join("\n")
      .slice(0, 140),
  }),
  component: ({ config }) => <Postcard {...config} />,
});

const size = { width: 148, height: 105 };
function Postcard({ tone, picture, title, text: words, to, caption }: z.output<typeof config>) {
  return (
    <>
      <Canvas size={size} tone={tone} padding={0}>
        <Photo
          src={picture}
          seed={title}
          columns={10}
          rows={7}
          style={{ position: "absolute", top: 0, left: 0, width: 420, height: 298 }}
        />
        {title !== "" && (
          <Area
            tone={tone}
            style={{ position: "absolute", left: 0, bottom: 28, maxWidth: 330, padding: 18 }}
          >
            <Headline size={sizeFor(title, 36, 26)}>{title}</Headline>
          </Area>
        )}
      </Canvas>
      <Canvas size={size} tone="white" padding={0}>
        <Row style={{ height: 297, padding: 22, gap: 20 }}>
          <Box style={{ width: 205 }}>
            <Body size={words.length > 260 ? 10 : 11.5}>{words}</Body>
            <Box style={{ flex: 1 }} />
            <Caption size={7}>{caption}</Caption>
          </Box>
          <Address lines={to.split("\n")} />
        </Row>
      </Canvas>
    </>
  );
}

function Address({ lines }: { lines: string[] }) {
  const { ink, muted } = useTone();
  // Without an address there are lines to write on.
  const shown = Array.from({ length: Math.max(4, lines.length) }, (_, index) => lines[index] ?? "");
  return (
    <Box style={{ flex: 1, borderLeftWidth: 0.8, borderColor: ink, paddingLeft: 20 }}>
      <Row style={{ justifyContent: "space-between", gap: 10 }}>
        <Box style={{ flex: 1 }}>
          <Brand size={8} height={16} />
        </Box>
        <Box style={{ width: 54, height: 66, borderWidth: 0.8, borderColor: muted }} />
      </Row>
      <Box style={{ flex: 1 }} />
      {shown.map((line, index) => (
        <Box
          key={String(index)}
          style={{ minHeight: 24, justifyContent: "flex-end", borderBottomWidth: 0.6 }}
        >
          <Text style={{ fontSize: 11.5, lineHeight: 1.35 }}>{line}</Text>
        </Box>
      ))}
    </Box>
  );
}
