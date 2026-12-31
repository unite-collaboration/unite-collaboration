import { Brand, GREY, INK, LINE, RecordText, Sheet, useColors } from "@unite/design";
import {
  type Block,
  Box,
  choice,
  day,
  defineTemplate,
  Image,
  image,
  language,
  line,
  mm,
  Page,
  Row,
  Text,
  text,
  useAsset,
  wordsOf,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  kicker: line(
    { en: "Above the title", de: "Über dem Titel" },
    { max: 50, hint: { en: "Such as Handbook", de: "Etwa Handbuch" } },
  ),
  lead: text({ en: "Below the title", de: "Unter dem Titel" }, { max: 260 }),
  version: line({ en: "Version", de: "Version" }, { max: 30 }),
  on: day({ en: "As of", de: "Stand" }),
  cover: image({ en: "Picture on the first page", de: "Bild auf der ersten Seite" }),
  chapters: choice(
    { en: "Chapters", de: "Kapitel" },
    {
      numbers: { en: "With numbers", de: "Mit Nummern" },
      pages: { en: "With numbers, each on a new page", de: "Mit Nummern, jedes auf neuer Seite" },
      plain: { en: "Without numbers", de: "Ohne Nummern" },
    },
  ),
});

export default defineTemplate({
  name: { en: "Handbook", de: "Handbuch" },
  description: {
    en: "The whole text of a document as a small book: title page, contents, and numbered chapters.",
    de: "Der ganze Text eines Dokuments als kleines Buch: Titelseite, Inhalt und nummerierte Kapitel.",
  },
  records: ["document"],
  needsRecord: true,
  config,
  example: {
    language: "de",
    kicker: "Handbuch",
    lead: "Was wir aus 24 Gesprächen gelernt haben, und wie wir damit arbeiten.",
    version: "1.2",
    on: "2026-04-14",
    cover: "",
    chapters: "numbers",
  },
  start: ({ language, today }) => ({
    language,
    kicker: language === "de" ? "Handbuch" : "Handbook",
    on: today,
    chapters: "numbers",
  }),
  component: ({ config }) => <Handbook {...config} />,
});

const levelOf = ({ type, props }: Block) => (type === "heading" ? Number(props.level ?? 1) : 0);

/** The text with a number in front of each heading of the first two levels, and the headings by themselves. */
function chaptersOf(blocks: readonly Block[], isNumbered: boolean) {
  const [chapters, entries]: [Block[][], { number: string; title: string; level: number }[]] = [
    [[]],
    [],
  ];
  const top = Math.min(...blocks.map(levelOf).filter(Boolean));
  let [first, second] = [0, 0];
  for (const block of blocks) {
    const level = levelOf(block) && levelOf(block) - top + 1;
    const title = level === 1 || level === 2 ? wordsOf(block).trim() : "";
    if (!title) {
      chapters.at(-1)?.push(block);
      continue;
    }
    [first, second] = level === 1 ? [first + 1, 0] : [first, second + 1];
    const number = !isNumbered ? "" : level === 1 ? `${first}` : `${first}.${second}`;
    entries.push({ number, title, level });
    if (level === 1) chapters.push([]);
    chapters.at(-1)?.push(number ? { ...block, content: `${number}   ${title}` } : block);
  }
  return { entries, chapters: chapters.filter((each) => each.length) };
}

function Handbook({ kicker, lead, version, on, cover, chapters: kind }: z.output<typeof config>) {
  const { record, own, t, day } = useAsset();
  const { color, accent, on: ink } = useColors();
  if (!record) return null;
  const { entries, chapters } = chaptersOf(record.text, kind !== "plain");
  const footer = [own.name, record.title].join(" · ");
  // A chapter with a page of its own has its heading as the title of that page.
  const parts =
    kind === "pages"
      ? chapters.map((blocks) => {
          const [first, ...others] = blocks;
          return first && levelOf(first)
            ? { title: wordsOf(first), blocks: others }
            : { title: record.title, blocks };
        })
      : [{ title: record.title, blocks: record.text.length ? chapters.flat() : [] }];
  const facts = [version && `Version ${version}`, on && day(on, "long")]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Page single style={{ fontSize: 9.5, lineHeight: 1.5, color: INK }}>
        <Box style={{ height: mm(150), backgroundColor: color }}>
          {cover && (
            <Image src={cover} style={{ width: "100%", height: mm(150), objectFit: "cover" }} />
          )}
          {!cover && (
            <Text
              style={{
                position: "absolute",
                left: mm(20),
                bottom: mm(14),
                color: ink,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {kicker}
            </Text>
          )}
        </Box>
        <Box style={{ paddingHorizontal: mm(20), paddingTop: mm(14) }}>
          {cover && kicker && (
            <Text style={{ fontSize: 14, lineHeight: 1.3, fontWeight: 600, marginBottom: 6 }}>
              {kicker}
            </Text>
          )}
          <Text
            style={{
              fontSize: record.title.length > 60 ? 25 : 34,
              fontWeight: 700,
              letterSpacing: -0.8,
              lineHeight: 1.12,
            }}
          >
            {record.title}
          </Text>
          {lead && (
            <Text
              style={{
                fontSize: 11.5,
                lineHeight: 1.45,
                color: GREY,
                marginTop: 12,
                maxWidth: mm(130),
              }}
            >
              {lead}
            </Text>
          )}
        </Box>
        <Row
          style={{
            position: "absolute",
            left: mm(20),
            right: mm(20),
            bottom: mm(16),
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          <Brand height={26} size={11} />
          <Text style={{ color: GREY }}>{facts}</Text>
        </Row>
      </Page>
      {entries.length > 0 && (
        <Sheet title={t("Inhalt", "Contents")} footer={footer}>
          {entries.map(({ number, title, level }, index) => (
            <Row
              key={String(index)}
              together
              style={{
                gap: 10,
                paddingLeft: level > 1 ? 34 : 0,
                paddingVertical: level > 1 ? 3 : 7,
                borderTopWidth: level > 1 || !index ? 0 : 0.6,
                borderColor: LINE,
              }}
            >
              {number && (
                <Text
                  style={{
                    width: level > 1 ? 26 : 24,
                    color: level > 1 ? GREY : accent,
                    fontWeight: level > 1 ? 400 : 600,
                  }}
                >
                  {number}
                </Text>
              )}
              <Text style={{ flex: 1, fontWeight: level > 1 ? 400 : 600 }}>{title}</Text>
            </Row>
          ))}
        </Sheet>
      )}
      {parts.map(({ title, blocks }, index) => (
        <Sheet key={String(index)} title={title} footer={footer}>
          <RecordText blocks={blocks} />
        </Sheet>
      ))}
    </>
  );
}
