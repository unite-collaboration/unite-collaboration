import { Area, Canvas, Caption, Headline, LABEL, Pattern, Rule, toneField } from "@unite/design";
import {
  Box,
  defineTemplate,
  flag,
  group,
  line,
  list,
  mm,
  Path,
  Row,
  Svg,
  Text,
  z,
} from "@unite/kit";

const person = group(
  { en: "Person", de: "Person" },
  {
    name: line({ en: "Name", de: "Name" }, { max: 40 }),
    role: line({ en: "Role or company", de: "Rolle oder Firma" }, { max: 50 }),
  },
);
const config = z.strictObject({
  tone: toneField(),
  event: line({ en: "Event", de: "Veranstaltung" }, { max: 50 }),
  people: list({ en: "People", de: "Menschen" }, person, { max: 400 }),
  blank: flag(
    { en: "Fill up with empty ones", de: "Mit leeren auffüllen" },
    { hint: { en: "To write on by hand", de: "Zum Beschriften von Hand" } },
  ),
});

export default defineTemplate({
  name: { en: "Name badges", de: "Namensschilder" },
  description: {
    en: "Badges of 90 × 65 mm for everybody at a meeting, eight on a sheet with crop marks.",
    de: "Schilder in 90 × 65 mm für alle, die zu einem Meeting kommen, acht pro Bogen mit Schnittmarken.",
  },
  records: ["meeting"],
  config,
  example: {
    tone: "green",
    event: "Ein Tag für den Hafen",
    people: [
      { name: "Mira Sommer", role: "Hafen & Söhne" },
      { name: "Jonas Falk", role: "Hafen & Söhne" },
      { name: "Aylin Berger", role: "Studio Nordlicht" },
      { name: "Theo Winter", role: "Tischlerei Winter" },
      { name: "Elif Kaya", role: "Stadtlabor Linz" },
      { name: "Maximiliane Hohenwarter", role: "Freie Journalistin" },
    ],
    blank: true,
  },
  start: ({ record }) => ({
    tone: "green",
    event: (record?.title ?? "").slice(0, 50),
    people: (record?.people ?? [])
      .slice(0, 400)
      .map(({ name, role }) => ({ name: name.slice(0, 40), role: role.slice(0, 50) })),
    blank: true,
  }),
  component: ({ config }) => <Badges {...config} />,
});

const SHEET = 8;
type Person = z.output<typeof person>;
function Badges({ tone, event, people, blank }: z.output<typeof config>) {
  const sheets: Person[][] = [];
  for (let at = 0; at < Math.max(1, people.length); at += SHEET)
    sheets.push(people.slice(at, at + SHEET));
  const across = [15, 105, 195].map((x) => `M${x} 8v6M${x} 283v6`);
  const down = [18.5, 83.5, 148.5, 213.5, 278.5].map((y) => `M4 ${y}h6M200 ${y}h6`);
  return sheets.map((sheet, index) => (
    <Canvas key={String(index)} tone="white" padding={0}>
      <Svg viewBox="0 0 210 297" style={{ position: "absolute", width: "100%", height: "100%" }}>
        <Path d={[...across, ...down].join("")} stroke="#000000" strokeWidth={0.1} fill="none" />
      </Svg>
      <Row style={{ flexWrap: "wrap", marginLeft: mm(15), marginTop: mm(18.5), width: mm(180.1) }}>
        {Array.from({ length: blank ? SHEET : sheet.length }, (_, at) => (
          <Badge key={String(at)} person={sheet[at]} event={event} tone={tone} />
        ))}
      </Row>
    </Canvas>
  ));
}

type BadgeProps = { person: Person | undefined; event: string } & Pick<
  z.output<typeof config>,
  "tone"
>;
function Badge({ person, event, tone }: BadgeProps) {
  const [first = "", ...others] = (person?.name ?? "").split(" ");
  return (
    <Area tone="paper" style={{ width: mm(90), height: mm(65) - 0.01 }}>
      <Area tone={tone} style={{ height: 40, paddingHorizontal: 18, justifyContent: "center" }}>
        <Pattern
          seed={person?.name ?? event}
          columns={2}
          rows={1}
          style={{ position: "absolute", right: 0, top: 0, width: 80, height: 40 }}
        />
        <Text style={{ width: 150, fontFamily: LABEL, fontSize: 9, lineHeight: 1.3 }}>{event}</Text>
      </Area>
      <Box style={{ flex: 1, padding: 18, justifyContent: "center" }}>
        {person ? (
          <>
            <Headline size={first.length > 7 ? 28 : 42}>{first}</Headline>
            <Headline size={20} light>
              {others.join(" ")}
            </Headline>
          </>
        ) : (
          <Rule style={{ marginTop: 44 }} />
        )}
        <Caption size={10} style={{ marginTop: 8 }}>
          {person?.role ?? ""}
        </Caption>
      </Box>
    </Area>
  );
}
