import {
  Body,
  Brand,
  Canvas,
  Caption,
  DISPLAY,
  Headline,
  Kicker,
  Rule,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  Circle,
  day,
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
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  tone: toneField(),
  title: line({ en: "Title", de: "Titel" }, { max: 24 }),
  names: list({ en: "For whom", de: "Für wen" }, line({ en: "Name", de: "Name" }, { max: 50 }), {
    max: 60,
    hint: { en: "A page for each", de: "Für jeden Namen eine Seite" },
  }),
  reason: line({ en: "What for", de: "Wofür" }, { max: 80 }),
  text: text({ en: "Text", de: "Text" }, { max: 220 }),
  seal: line({ en: "In the seal", de: "Im Siegel" }, { max: 5 }),
  place: line({ en: "Place", de: "Ort" }, { max: 30 }),
  day: day({ en: "Day", de: "Tag" }),
  signers: list(
    { en: "Who signs", de: "Wer unterschreibt" },
    group(
      { en: "Person", de: "Person" },
      {
        name: line({ en: "Name", de: "Name" }, { max: 32 }),
        role: line({ en: "Role", de: "Rolle" }, { max: 40 }),
      },
    ),
    { max: 2 },
  ),
});
type Config = z.output<typeof config>;

export default defineTemplate({
  name: { en: "Certificate", de: "Urkunde" },
  description: {
    en: "A certificate for a course, a prize or an achievement, with a seal and room for signatures.",
    de: "Eine Urkunde für einen Kurs, einen Preis oder eine Leistung, mit Siegel und Platz für Unterschriften.",
  },
  records: ["contact"],
  config,
  example: {
    language: "de",
    tone: "paper",
    title: "Urkunde",
    names: ["Mira Sommer"],
    reason: "Werkstatt „Gut zuhören“, drei Tage",
    text: "Sie hat Gespräche geführt, ausgewertet und vorgestellt, und dabei Fragen gestellt, auf die sonst niemand gekommen ist.",
    seal: "2026",
    place: "Wien",
    day: "2026-06-12",
    signers: [
      { name: "Aylin Berger", role: "Leitung der Werkstatt" },
      { name: "Jonas Falk", role: "Begleitung" },
    ],
  },
  start: ({ record, language, own, today }) => ({
    language,
    tone: "paper",
    title: language === "de" ? "Urkunde" : "Certificate",
    names: record ? [record.title.slice(0, 50)] : [],
    seal: today.slice(0, 4),
    place: (own.address.at(-1) ?? "").replace(/^[\d\s-]+/, "").slice(0, 30),
    day: today,
  }),
  component: ({ config }) =>
    (config.names.length ? config.names : [""]).map((name, index) => (
      <Certificate key={String(index)} {...config} name={name} />
    )),
});

function Certificate({ name, title, ...props }: Config & { name: string }) {
  const { t, day } = useAsset();
  const date = [props.place, props.day && day(props.day, "long")].filter(Boolean).join(", ");
  return (
    <Canvas orientation="landscape" tone={props.tone} padding={0}>
      <Frame />
      <Seal>{props.seal}</Seal>
      <Box style={{ height: 595, paddingTop: 58, paddingBottom: 50, paddingHorizontal: 66 }}>
        <Brand size={12} height={26} />
        <Box style={{ maxWidth: 540, marginTop: 20 }}>
          <Headline size={sizeFor(title, 92, 11)}>{title}</Headline>
          <Kicker style={{ fontSize: 12, marginTop: 26 }}>{name && t("für", "for")}</Kicker>
          <Text style={{ fontFamily: DISPLAY, fontStyle: "italic", fontSize: 44, lineHeight: 1.1 }}>
            {name}
          </Text>
          <Headline size={18} style={{ marginTop: 16, marginBottom: 6 }}>
            {props.reason}
          </Headline>
          <Body size={13}>{props.text}</Body>
        </Box>
        <Box style={{ flex: 1 }} />
        <Row style={{ gap: 26 }}>
          <Signed name={date} />
          {props.signers.map((each, index) => (
            <Signed key={String(index)} {...each} />
          ))}
        </Row>
      </Box>
    </Canvas>
  );
}

function Signed({ name, role = "" }: { name: string; role?: string }) {
  const { ink } = useTone();
  if (!name && !role) return null;
  return (
    <Box style={{ width: 215, height: 46 }}>
      <Rule style={{ marginBottom: 6 }} />
      <Caption size={10} style={{ color: ink }}>
        {name}
      </Caption>
      <Caption size={9}>{role}</Caption>
    </Box>
  );
}
function Frame() {
  const { ink, accent } = useTone();
  const at = (edge: number) =>
    ({ position: "absolute", top: edge, left: edge, right: edge, bottom: edge }) as const;
  return (
    <>
      <Box style={{ ...at(22), borderWidth: 6, borderColor: accent }} />
      <Box style={{ ...at(33), borderWidth: 0.8, borderColor: ink }} />
    </>
  );
}
function Seal({ children }: { children: string }) {
  const { accent, ground } = useTone();
  if (!children) return null;
  const turns = Array.from({ length: 24 }, (_, index) => (index / 12) * Math.PI);
  return (
    <Box style={{ position: "absolute", right: 72, top: 84, width: 170, height: 250 }}>
      <Svg viewBox="0 0 170 250" style={{ position: "absolute", top: 0, width: 170, height: 250 }}>
        <Path d="M50 130l-16 112l34 -22l17 24l17 -24l34 22l-16 -112z" fill={accent} opacity={0.7} />
        {turns.map((turn) => (
          <Circle
            key={turn}
            cx={85 + 72 * Math.cos(turn)}
            cy={85 + 72 * Math.sin(turn)}
            r={11}
            fill={accent}
          />
        ))}
        <Circle cx={85} cy={85} r={74} fill={accent} />
        <Circle cx={85} cy={85} r={60} fill="none" stroke={ground} strokeWidth={1.6} />
      </Svg>
      <Box style={{ height: 168, justifyContent: "center" }}>
        <Headline
          size={children.length > 4 ? 28 : 34}
          style={{ color: ground, textAlign: "center" }}
        >
          {children}
        </Headline>
      </Box>
    </Box>
  );
}
