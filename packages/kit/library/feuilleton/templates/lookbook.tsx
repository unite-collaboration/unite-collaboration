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
  sizeFor,
  type Tone,
  toneField,
} from "@unite/design";
import {
  Box,
  choice,
  defineTemplate,
  group,
  image,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  text,
  z,
} from "@unite/kit";
import type { ReactNode } from "react";

const page = group(
  { en: "Page", de: "Seite" },
  {
    look: choice(
      { en: "Picture", de: "Bild" },
      {
        full: { en: "On the whole page", de: "Auf der ganzen Seite" },
        frame: { en: "With room around it", de: "Mit Rand" },
        half: { en: "Next to a text", de: "Neben einem Text" },
      },
    ),
    picture: image({ en: "Picture", de: "Bild" }),
    title: line({ en: "Title", de: "Titel" }, { max: 50 }),
    text: text({ en: "Text", de: "Text" }, { max: 260 }),
    tone: toneField(),
  },
);
type PageOf = z.output<typeof page>;
const config = z.strictObject({
  tone: toneField(),
  kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
  title: line({ en: "Title", de: "Titel" }, { max: 50 }),
  lead: text({ en: "Below it", de: "Darunter" }, { max: 120 }),
  picture: image({ en: "Picture on the cover", de: "Bild auf dem Titel" }),
  pages: list({ en: "Pages", de: "Seiten" }, page, { max: 60 }),
  closing: line({ en: "On the last page", de: "Auf der letzten Seite" }, { max: 60 }),
});

export default defineTemplate({
  name: { en: "Lookbook", de: "Lookbook" },
  description: {
    en: "Square pages of 21 cm on which the pictures speak, such as for a collection or a project.",
    de: "Quadratische Seiten mit 21 cm, auf denen die Bilder sprechen, etwa für eine Kollektion oder ein Projekt.",
  },
  records: ["document"],
  config,
  example: {
    tone: "blue",
    kicker: "Hafen & Söhne, Sommer 2026",
    title: "Dinge, die bleiben",
    lead: "Stücke aus der Werkstatt, dort gezeigt, wo sie gebraucht werden.",
    picture: "",
    pages: [
      {
        look: "full",
        title: "Am Wasser",
        text: "Frühmorgens, Hafenbecken 2",
        picture: "",
        tone: "red",
      },
      {
        look: "half",
        title: "Der Tisch am Fenster",
        text: "Geölte Esche, zwei Stühle, viel Licht. Hier beginnt jedes Gespräch, und manches dauert den ganzen Vormittag.",
        picture: "",
        tone: "ochre",
      },
      {
        look: "frame",
        title: "Haken, handgeschmiedet",
        text: "Halten Jacken, Seile und Versprechen.",
        picture: "",
        tone: "paper",
      },
      {
        look: "half",
        title: "Kiste Nummer sieben",
        text: "Trägt vier Flaschen oder einen halben Samstag.",
        picture: "",
        tone: "green",
      },
    ],
    closing: "Kommt vorbei und fasst alles an.",
  },
  start: ({ record }) => {
    const tones: Tone[] = ["red", "ochre", "paper", "green"];
    const sections = sectionsOf(record?.text ?? []);
    return {
      tone: "blue",
      title: shorten(record?.title ?? "", 50),
      lead: shorten(sections.find(({ title }) => !title)?.paragraphs[0] ?? "", 120),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      pages: sections
        .map(({ title, picture, paragraphs, points }) => ({
          title,
          picture,
          text: paragraphs[0] ?? points.join(". "),
        }))
        .filter(({ title, picture, text }) => title && (picture || text))
        .slice(0, 60)
        .map(({ title, picture, text }, index) => ({
          look: text ? "half" : "full",
          picture,
          title: shorten(title, 50),
          text: shorten(text, 260),
          tone: tones[index % tones.length] ?? "red",
        })),
    };
  },
  component: ({ config: { tone, title, pages, ...cover } }) => (
    <>
      <Square tone={tone}>
        <Row style={{ height: 595 }}>
          <Photo
            src={cover.picture}
            seed={title}
            columns={3}
            rows={9}
            style={{ width: 198, height: 595 }}
          />
          <Box style={{ width: 397, padding: 40 }}>
            <Brand size={13} height={26} />
            <Box style={{ flex: 1 }} />
            <Kicker style={{ fontSize: 12, marginBottom: 10 }}>{cover.kicker}</Kicker>
            <Headline size={sizeFor(title, 62, 20)}>{title}</Headline>
            <Lead size={17} style={{ marginTop: 16 }}>
              {cover.lead}
            </Lead>
          </Box>
        </Row>
      </Square>
      {pages.map((each, index) => (
        <Look key={String(index)} {...each} isMirrored={index % 4 === 3} />
      ))}
      <Square tone={tone}>
        <Box style={{ height: 595, padding: 40, justifyContent: "space-between" }}>
          <Headline size={sizeFor(cover.closing, 58, 40)}>{cover.closing}</Headline>
          <Brand size={13} height={26} />
        </Box>
      </Square>
    </>
  ),
});

const Square = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <Canvas size={{ width: 210, height: 210 }} tone={tone} padding={0}>
    {children}
  </Canvas>
);

function Look({
  look,
  picture,
  title,
  text: words,
  tone,
  isMirrored,
}: PageOf & { isMirrored: boolean }) {
  const seed = title + words;
  if (look === "half")
    return (
      <Square tone={tone}>
        <Row style={{ height: 595, ...(isMirrored && { flexDirection: "row-reverse" }) }}>
          <Photo
            src={picture}
            seed={seed}
            columns={4}
            rows={8}
            style={{ width: 298, height: 595 }}
          />
          <Box style={{ width: 297, padding: 34, justifyContent: "flex-end" }}>
            <Headline size={sizeFor(title, 34, 28)} style={{ marginBottom: 12 }}>
              {title}
            </Headline>
            <Body size={14}>{words}</Body>
          </Box>
        </Row>
      </Square>
    );
  if (look === "frame")
    return (
      <Square tone={tone}>
        <Box style={{ height: 595, paddingHorizontal: 84, paddingTop: 54 }}>
          <Photo
            src={picture}
            seed={seed}
            columns={6}
            rows={5}
            style={{ width: 427, height: 356 }}
          />
          <Headline size={24} style={{ marginTop: 22 }}>
            {title}
          </Headline>
          <Caption size={11} style={{ marginTop: 6 }}>
            {words}
          </Caption>
        </Box>
      </Square>
    );
  return (
    <Square tone={tone}>
      <Photo src={picture} seed={seed} columns={7} rows={7} style={{ width: 595, height: 595 }} />
      {(title || words) && (
        <Area
          tone={tone}
          style={{ position: "absolute", right: 0, bottom: 40, maxWidth: 380, padding: 22 }}
        >
          <Headline size={26}>{title}</Headline>
          <Caption size={11} style={{ marginTop: 4 }}>
            {words}
          </Caption>
        </Area>
      )}
    </Square>
  );
}
