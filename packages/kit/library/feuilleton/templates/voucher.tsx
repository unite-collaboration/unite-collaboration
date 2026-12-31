import {
  Area,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  LABEL,
  Pattern,
  toneField,
  useTone,
} from "@unite/design";
import { Box, day, defineTemplate, language, line, Row, Text, text, useAsset, z } from "@unite/kit";

const config = z.strictObject({
  language: language(),
  tone: toneField(),
  title: line({ en: "Title", de: "Titel" }, { max: 40 }),
  value: line(
    { en: "Value", de: "Wert" },
    { max: 8, hint: { en: "Such as €50", de: "Zum Beispiel 50 €" } },
  ),
  what: text({ en: "What for", de: "Wofür" }, { max: 100 }),
  to: line({ en: "For", de: "Für" }, { max: 24 }),
  from: line({ en: "From", de: "Von" }, { max: 24 }),
  code: line({ en: "Code", de: "Code" }, { max: 16 }),
  validUntil: day({ en: "Valid until", de: "Gültig bis" }),
  terms: text({ en: "Small print", de: "Kleingedrucktes" }, { max: 150 }),
});

export default defineTemplate({
  name: { en: "Voucher", de: "Gutschein" },
  description: {
    en: "A voucher for a long envelope, with its value, a code and lines to fill in by hand.",
    de: "Ein Gutschein für ein langes Kuvert, mit Wert, Code und Linien zum Ausfüllen von Hand.",
  },
  records: [],
  config,
  example: {
    language: "de",
    tone: "ochre",
    title: "Gutschein",
    value: "50 €",
    what: "Für eine Stunde Beratung am Tisch beim Fenster, Kaffee inklusive.",
    to: "Mira",
    from: "",
    code: "HAFEN-2026-17",
    validUntil: "2027-06-30",
    terms:
      "Einzulösen im Laden, Uferstraße 48, 4020 Linz. Keine Barauszahlung. Ein Restbetrag bleibt gutgeschrieben.",
  },
  start: ({ language }) => ({
    language,
    tone: "ochre",
    title: language === "de" ? "Gutschein" : "Voucher",
  }),
  component: ({ config }) => <Voucher {...config} />,
});

function Voucher(props: z.output<typeof config>) {
  const { t, day } = useAsset();
  const { value } = props;
  return (
    <Canvas size={{ width: 210, height: 99 }} tone="paper" padding={0}>
      <Row style={{ height: 280.6 }}>
        <Area tone={props.tone} style={{ width: 246, overflow: "hidden" }}>
          <Pattern
            seed={props.title + value}
            columns={8}
            rows={2}
            style={{ height: 61.5, width: 246 }}
          />
          <Box style={{ flex: 1, padding: 24, justifyContent: "space-between" }}>
            <Headline size={props.title.length > 22 ? 17 : 24}>{props.title}</Headline>
            <Text
              style={{
                fontFamily: DISPLAY,
                fontWeight: 900,
                fontSize: value.length > 6 ? 46 : value.length > 4 ? 62 : 84,
                lineHeight: 1,
                letterSpacing: -1.5,
              }}
            >
              {value}
            </Text>
          </Box>
        </Area>
        <Box style={{ flex: 1, paddingVertical: 24, paddingLeft: 28, paddingRight: 26 }}>
          <Brand size={11} height={22} />
          <Headline size={props.what.length > 70 ? 15 : 18} light style={{ marginTop: 14 }}>
            {props.what}
          </Headline>
          <Row style={{ gap: 18, marginTop: 20 }}>
            <Written label={t("Für", "For")}>{props.to}</Written>
            <Written label={t("Von", "From")}>{props.from}</Written>
          </Row>
          <Box style={{ position: "absolute", left: 28, right: 26, bottom: 22 }}>
            <Row style={{ gap: 18, marginBottom: 10 }}>
              <Fact label="Code">{props.code}</Fact>
              <Fact label={t("Gültig bis", "Valid until")}>
                {props.validUntil && day(props.validUntil, "long")}
              </Fact>
            </Row>
            <Caption size={8}>{props.terms}</Caption>
          </Box>
        </Box>
      </Row>
      <Box
        style={{
          position: "absolute",
          left: 246,
          top: 0,
          height: 280.6,
          borderLeftWidth: 1.4,
          borderStyle: "dashed",
          borderColor: "#faf5ec",
        }}
      />
    </Canvas>
  );
}

/** A line with a name on it, or empty to write on. */
function Written({ label, children }: { label: string; children: string }) {
  const { ink } = useTone();
  return (
    <Box style={{ flex: 1 }}>
      <Box
        style={{ height: 22, justifyContent: "flex-end", borderBottomWidth: 0.8, borderColor: ink }}
      >
        <Text
          style={{
            fontFamily: DISPLAY,
            fontStyle: "italic",
            fontSize: children.length > 18 ? 9.5 : 15,
            lineHeight: 1.3,
          }}
        >
          {children}
        </Text>
      </Box>
      <Caption size={8} style={{ marginTop: 3 }}>
        {label}
      </Caption>
    </Box>
  );
}
function Fact({ label, children }: { label: string; children: string }) {
  if (!children) return null;
  return (
    <Box style={{ flex: 1 }}>
      <Kicker style={{ fontSize: 8, marginBottom: 2 }}>{label}</Kicker>
      <Text style={{ fontFamily: LABEL, fontWeight: 700, fontSize: 11, lineHeight: 1.25 }}>
        {children}
      </Text>
    </Box>
  );
}
