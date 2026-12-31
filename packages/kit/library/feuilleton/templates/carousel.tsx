import {
  Body,
  Brand,
  Canvas,
  Headline,
  Kicker,
  Lead,
  sizeFor,
  type Tone,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  Circle,
  defineTemplate,
  group,
  line,
  list,
  Row,
  Svg,
  sectionsOf,
  shorten,
  text,
  z,
} from "@unite/kit";
import type { ReactNode } from "react";

const slide = group(
  { en: "Picture", de: "Bild" },
  {
    title: line({ en: "Title", de: "Titel" }, { max: 50 }),
    text: text({ en: "Text", de: "Text" }, { max: 140 }),
  },
);

export default defineTemplate({
  name: { en: "Carousel", de: "Karussell" },
  description: {
    en: "Square pictures to swipe through on social media: a start, one thought on each, and an end.",
    de: "Quadratische Bilder zum Wischen für Social Media: ein Einstieg, ein Gedanke pro Bild und ein Ende.",
  },
  records: ["document", "idea"],
  config: z.strictObject({
    tone: toneField(),
    kicker: line({ en: "Above the title", de: "Über dem Titel" }, { max: 40 }),
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    slides: list({ en: "Pictures", de: "Bilder" }, slide, { max: 8 }),
    closing: line({ en: "At the end", de: "Zum Schluss" }, { max: 40 }),
    call: text({ en: "What to do now", de: "Was jetzt zu tun ist" }, { max: 80 }),
  }),
  example: {
    tone: "ink",
    kicker: "Aus 24 Gesprächen",
    title: "Drei Dinge, die Läden falsch machen",
    slides: [
      {
        title: "Sie reden zuerst.",
        text: "Wer etwas sucht, will es erklären dürfen. Frag, und dann warte.",
      },
      {
        title: "Sie verstecken die Zeiten.",
        text: "An der Tür steht etwas anderes als im Netz. Das kostet mehr Besuche als jeder Preis.",
      },
      {
        title: "Sie zählen nur, was sie verkaufen.",
        text: "Wer gut beraten wurde und nichts kauft, kommt im Schnitt dreimal so oft wieder.",
      },
    ],
    closing: "Und bei euch?",
    call: "Schreibt uns, was ihr am Hafen vermisst.",
  },
  start: ({ record }) => ({
    tone: "ink",
    title: shorten(record?.title ?? "", 60),
    slides: sectionsOf(record?.text ?? [])
      .filter(({ title, paragraphs, points }) => title && (paragraphs[0] || points[0]))
      .slice(0, 8)
      .map(({ title, paragraphs, points }) => ({
        title: shorten(title, 50),
        text: shorten(paragraphs[0] ?? points.join(". "), 140),
      })),
  }),
  component: ({ config: { tone, kicker, title, slides, closing, call } }) => {
    const hasEnd = closing !== "" || call !== "";
    const count = slides.length + (hasEnd ? 2 : 1);
    return (
      <>
        <Slide tone={tone} at={0} count={count}>
          <Kicker style={{ fontSize: 14, marginBottom: 12 }}>{kicker}</Kicker>
          <Headline size={sizeFor(title, 46, 38)}>{title}</Headline>
        </Slide>
        {slides.map((slide, index) => (
          <Slide key={String(index)} tone={tone} at={index + 1} count={count}>
            <Numeral>{index + 1}</Numeral>
            <Headline size={slide.title.length > 30 ? 25 : 32} style={{ marginBottom: 10 }}>
              {slide.title}
            </Headline>
            <Body size={slide.text.length > 110 ? 15.5 : 18}>{slide.text}</Body>
          </Slide>
        ))}
        {hasEnd && (
          <Slide tone={tone} at={count - 1} count={count}>
            <Headline size={sizeFor(closing, 46, 38)}>{closing}</Headline>
            <Lead size={20}>{call}</Lead>
          </Slide>
        )}
      </>
    );
  },
});

const SIDE = 383;
interface SlideProps {
  tone: Tone;
  at: number;
  count: number;
  children: ReactNode;
}
const Slide = ({ tone, at, count, children }: SlideProps) => (
  <Canvas size={{ width: 135, height: 135 }} tone={tone} padding={0}>
    <Dots at={at} count={count} />
    <Box style={{ height: 382, padding: 32 }}>
      {children}
      <Box style={{ flex: 1 }} />
      <Row style={{ justifyContent: "center" }}>
        <Brand size={9.5} height={18} />
      </Row>
    </Box>
  </Canvas>
);
function Numeral({ children }: { children: number }) {
  const { accent } = useTone();
  return (
    <Headline size={52} style={{ color: accent, marginBottom: 8 }}>
      {String(children)}
    </Headline>
  );
}
/** One long strip of circles. Those between two pictures go on in the next one, which invites to swipe. */
function Dots({ at, count }: { at: number; count: number }) {
  const { accent, soft } = useTone();
  return (
    <Svg
      viewBox={`${at * SIDE} 0 ${SIDE} ${SIDE}`}
      style={{ position: "absolute", top: 0, left: 0, width: SIDE, height: SIDE }}
    >
      {Array.from({ length: count - 1 }, (_, index) => (index + 1) * SIDE).map((x, index) => (
        <Circle
          key={x}
          cx={x}
          cy={index % 2 ? 352 : 340}
          r={index % 2 ? 34 : 46}
          fill={index % 2 ? soft : accent}
        />
      ))}
    </Svg>
  );
}
