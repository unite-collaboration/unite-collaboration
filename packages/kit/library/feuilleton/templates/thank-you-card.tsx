import { Body, Brand, Canvas, DISPLAY, Headline, Pattern, toneField } from "@unite/design";
import { Box, defineTemplate, language, line, Text, text, z } from "@unite/kit";

export default defineTemplate({
  name: { en: "Thank-you card", de: "Dankeskarte" },
  description: {
    en: "A card in A6 with one large word in front and a few personal ones on the back.",
    de: "Eine Karte in A6 mit einem großen Wort vorne und ein paar persönlichen hinten.",
  },
  records: ["contact", "company"],
  config: z.strictObject({
    language: language(),
    tone: toneField(),
    word: line({ en: "Large word", de: "Großes Wort" }, { max: 14 }),
    greeting: line({ en: "Greeting", de: "Anrede" }, { max: 40 }),
    text: text({ en: "Text", de: "Text" }, { max: 380 }),
    from: line({ en: "From", de: "Von" }, { max: 50 }),
  }),
  example: {
    language: "de",
    tone: "ochre",
    word: "Danke",
    greeting: "Liebe Mira,",
    text: "ohne dich hätten wir die Hälfte der Gespräche nie geführt. Du kennst alle am Hafen, und alle kennen dich.\n\nDanke für dein Vertrauen, die ehrlichen Worte und den starken Kaffee.",
    from: "Aylin und Jonas",
  },
  start: ({ record, language }) => {
    const name = record?.contact?.name.split(" ")[0]?.slice(0, 30);
    const hello = language === "de" ? "Hallo" : "Hello";
    return {
      language,
      tone: "ochre",
      word: language === "de" ? "Danke" : "Thanks",
      greeting: name ? `${hello} ${name},` : "",
    };
  },
  component: ({ config: { tone, word, greeting, text: words, from } }) => {
    const size = Math.min(142, 560 / Math.max(1, word.length));
    return (
      <>
        <Canvas size="A6" tone={tone} padding={0}>
          <Pattern
            seed={word}
            columns={2}
            rows={8}
            style={{ position: "absolute", right: 0, top: 0, width: 105, height: 420 }}
          />
          <Headline
            size={size}
            style={{
              // Turned around its middle, which is the middle of what the shapes leave free.
              position: "absolute",
              left: 96 - 210,
              top: 210 - size * 0.51,
              width: 420,
              textAlign: "center",
              transform: "rotate(-90deg)",
            }}
          >
            {word}
          </Headline>
        </Canvas>
        <Canvas size="A6" padding={0}>
          <Box style={{ height: 419, padding: 30 }}>
            <Headline size={19}>{greeting}</Headline>
            <Body size={words.length > 260 ? 11.5 : 13} style={{ marginTop: 9 }}>
              {words}
            </Body>
            <Box style={{ flex: 1 }} />
            <Text
              style={{ fontFamily: DISPLAY, fontStyle: "italic", fontSize: 19, lineHeight: 1.2 }}
            >
              {from}
            </Text>
            <Box style={{ marginTop: 20 }}>
              <Brand size={8.5} height={16} />
            </Box>
          </Box>
        </Canvas>
      </>
    );
  },
});
