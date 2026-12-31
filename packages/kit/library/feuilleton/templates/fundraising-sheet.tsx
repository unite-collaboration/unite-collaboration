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
  Rule,
  sizeFor,
  toneField,
  useTone,
} from "@unite/design";
import {
  Box,
  defineTemplate,
  group,
  image,
  language,
  line,
  list,
  mm,
  money,
  QrCode,
  Row,
  sectionsOf,
  shorten,
  text,
  useAsset,
  z,
} from "@unite/kit";

export default defineTemplate({
  name: { en: "Fundraising sheet", de: "Spendenblatt" },
  description: {
    en: "One page that asks for donations for a project: why, what an amount does, the account and a code to pay with.",
    de: "Eine Seite, die um Spenden für ein Projekt bittet: warum, was ein Betrag bewirkt, das Konto und ein Code zum Überweisen.",
  },
  records: ["project"],
  config: z.strictObject({
    language: language(),
    title: line({ en: "Title", de: "Titel" }, { max: 60 }),
    lead: text({ en: "In one sentence", de: "In einem Satz" }, { max: 160 }),
    text: text({ en: "Text", de: "Text" }, { max: 420 }),
    goal: money({ en: "What is needed", de: "Was gebraucht wird" }),
    raised: money({ en: "What is there already", de: "Was schon da ist" }),
    amounts: list(
      { en: "What an amount does", de: "Was ein Betrag bewirkt" },
      group(
        { en: "Amount", de: "Betrag" },
        {
          amount: money({ en: "Amount", de: "Betrag" }),
          effect: line({ en: "Does", de: "Bewirkt" }, { max: 70 }),
        },
      ),
      { max: 3 },
    ),
    purpose: line(
      { en: "Reference", de: "Verwendungszweck" },
      {
        max: 60,
        hint: { en: "So that it reaches the project", de: "Damit es beim Projekt ankommt" },
      },
    ),
    account: line(
      { en: "Account holder", de: "Kontoinhaber" },
      { max: 70, hint: { en: "Empty for your own account", de: "Leer für das eigene Konto" } },
    ),
    iban: line({ en: "IBAN", de: "IBAN" }, { max: 42 }),
    note: text({ en: "Small print", de: "Kleingedrucktes" }, { max: 160 }),
    picture: image({ en: "Picture", de: "Bild" }),
    tone: toneField(),
  }),
  example: {
    language: "de",
    title: "Ein Steg für alle",
    lead: "Zwischen Laden und Wasser fehlen elf Meter. Dann kommen auch Rollstühle und Kinderwagen ans Ufer.",
    text: "Der alte Steg am Linzer Hafen hat drei Stufen und kein Geländer. Gemeinsam mit den Menschen, die hier wohnen, haben wir einen neuen geplant: breit, flach und mit einer Bank am Ende.\n\nDas Holz ist bestellt, die Genehmigung liegt vor. Gebaut wird im Juni, mit vielen Freiwilligen.",
    goal: 1_800_000,
    raised: 1_120_000,
    amounts: [
      { amount: 2_500, effect: "bezahlt eine Planke aus Lärchenholz" },
      { amount: 12_000, effect: "bringt einen Meter Geländer ans Wasser" },
      { amount: 50_000, effect: "stellt die Bank auf, mit deinem Namen darauf" },
    ],
    purpose: "Steg für alle",
    account: "",
    iban: "",
    note: "Was am Ende übrig bleibt, geht in die Pflege des Stegs.",
    picture: "",
    tone: "blue",
  },
  start: ({ record, language }) => {
    const sections = record ? sectionsOf(record.text) : [];
    const [lead = "", ...rest] = sections.flatMap(({ paragraphs }) => paragraphs);
    return {
      language,
      title: shorten(record?.title ?? "", 60),
      lead: shorten(lead, 160),
      text: shorten(rest.join(" "), 420),
      goal: 0,
      raised: 0,
      amounts: [2_500, 5_000, 10_000].map((amount) => ({ amount, effect: "" })),
      purpose: shorten(record?.title ?? "", 60),
      picture: sections.find(({ picture }) => picture)?.picture ?? "",
      tone: "blue",
    };
  },
  component: ({ config }) => {
    const { own, t } = useAsset();
    const { title, amounts, purpose, tone } = config;
    const holder = config.account || own.name;
    const iban = (config.iban || own.iban).replace(/\s/g, "");
    const bic = config.iban ? "" : own.bic;
    // What the apps of banks read. Without an amount, so that people enter their own.
    const code =
      iban && ["BCD", "002", "1", "SCT", bic, holder, iban, "", "", "", purpose].join("\n");
    return (
      <Canvas tone={tone} padding={0}>
        <Row style={{ height: 300 }}>
          <Box style={{ width: 340, padding: 36, justifyContent: "space-between" }}>
            <Brand size={12} />
            <Headline size={sizeFor(title, 62, 20)}>{title}</Headline>
          </Box>
          <Photo
            src={config.picture}
            seed={title}
            columns={5}
            rows={6}
            style={{ width: mm(210) - 340, height: 300 }}
          />
        </Row>
        <Area tone="paper" style={{ flex: 1, padding: 36, paddingTop: 26, paddingBottom: 24 }}>
          <Row style={{ gap: 26 }}>
            <Box style={{ flex: 1.25 }}>
              <Lead size={16} style={{ marginTop: 0 }}>
                {config.lead}
              </Lead>
              <Box style={{ marginTop: 12 }}>
                <Body size={10.5}>{config.text}</Body>
              </Box>
            </Box>
            <Box style={{ flex: 1, gap: 9 }}>
              {amounts
                .filter(({ effect }) => effect)
                .map(({ amount, effect }, index) => (
                  <Amount key={String(index)} amount={amount} effect={effect} />
                ))}
            </Box>
          </Row>
          <Box style={{ flex: 1 }} />
          {config.goal > 0 && <Progress goal={config.goal} raised={config.raised} />}
        </Area>
        <Row style={{ paddingHorizontal: 36, paddingVertical: 24, gap: 24, alignItems: "center" }}>
          {code && (
            <Area tone="white" style={{ padding: 9 }}>
              <QrCode value={code} size={104} />
            </Area>
          )}
          <Box style={{ flex: 1 }}>
            <Kicker>{t("So kannst du spenden", "How to donate")}</Kicker>
            <Headline size={19}>{iban.replace(/(.{4})(?=.)/g, "$1 ")}</Headline>
            <Body size={11} style={{ marginTop: 4 }}>
              {[holder, purpose && `${t("Verwendungszweck", "Reference")}: **${purpose}**`]
                .filter(Boolean)
                .join("\n")}
            </Body>
            <Caption style={{ marginTop: 6 }}>
              {[
                code &&
                  t(
                    "Der Code funktioniert mit den meisten Banking-Apps.",
                    "The code works with most banking apps.",
                  ),
                config.note,
              ]
                .filter(Boolean)
                .join(" ")}
            </Caption>
          </Box>
        </Row>
      </Canvas>
    );
  },
});

const whole = (written: string) => written.replace(/[,.]00(?=\D|$)/, "");

function Amount({ amount, effect }: { amount: number; effect: string }) {
  const { money: write } = useAsset();
  const { accent } = useTone();
  return (
    <Box>
      <Rule thick style={{ marginBottom: 5 }} />
      <Headline size={28} style={{ color: accent }}>
        {whole(write(amount))}
      </Headline>
      <Caption size={9}>{effect}</Caption>
    </Box>
  );
}

function Progress({ goal, raised }: { goal: number; raised: number }) {
  const { t, money: write } = useAsset();
  const { accent, soft } = useTone();
  const share = Math.max(0, Math.min(100, (raised / goal) * 100));
  return (
    <Box>
      <Row style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <Headline size={19}>
          {`${whole(write(raised))} ${t("sind schon da", "are already there")}`}
        </Headline>
        <Caption size={9.5}>{`${t("Ziel", "Goal")}: ${whole(write(goal))}`}</Caption>
      </Row>
      <Box style={{ height: 20, backgroundColor: soft }}>
        <Box style={{ height: 20, width: `${share}%`, backgroundColor: accent }} />
      </Box>
    </Box>
  );
}
