import { GREY, Heading, LINE, Note, P, Sheet, Signatures, Table, useColors } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  group,
  Inline,
  language,
  line,
  list,
  Row,
  sectionsOf,
  shorten,
  Text,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  title: line({ en: "Title", de: "Titel" }, { max: 90 }),
  number: line({ en: "Number", de: "Nummer" }, { max: 20 }),
  version: line({ en: "Version", de: "Version" }, { max: 20 }),
  on: day({ en: "Valid from", de: "Gültig ab" }),
  owner: line({ en: "Who is responsible", de: "Verantwortlich" }, { max: 60 }),
  approver: line(
    { en: "Approved by", de: "Freigegeben von" },
    { max: 60, hint: { en: "Empty for no signature", de: "Leer für keine Unterschrift" } },
  ),
  purpose: text({ en: "What it is for", de: "Zweck" }, { max: 700 }),
  scope: text(
    { en: "When it applies, and to whom", de: "Wann und für wen sie gilt" },
    { max: 500 },
  ),
  needed: list(
    { en: "What you need", de: "Was man braucht" },
    line({ en: "Entry", de: "Punkt" }, { max: 60 }),
    { max: 12 },
  ),
  steps: list(
    { en: "Steps", de: "Schritte" },
    group(
      { en: "Step", de: "Schritt" },
      {
        title: line({ en: "What to do", de: "Was zu tun ist" }, { max: 120 }),
        text: text({ en: "How exactly", de: "Wie genau" }, { max: 700 }),
        who: line({ en: "Who", de: "Wer" }, { max: 50 }),
        warning: text({ en: "Mind this", de: "Achtung" }, { max: 240 }),
      },
    ),
    { max: 30 },
  ),
  changes: list(
    { en: "What has changed", de: "Änderungen" },
    group(
      { en: "Change", de: "Änderung" },
      {
        version: line({ en: "Version", de: "Version" }, { max: 20 }),
        on: day({ en: "Day", de: "Tag" }),
        text: line({ en: "What", de: "Was" }, { max: 160 }),
      },
    ),
    { max: 12 },
  ),
});

export default defineTemplate({
  name: { en: "Procedure (SOP)", de: "Arbeitsanweisung (SOP)" },
  description: {
    en: "How something is done, step by step, with who does it, warnings, versions and an approval.",
    de: "Wie etwas gemacht wird, Schritt für Schritt, mit Zuständigen, Warnungen, Versionen und Freigabe.",
  },
  records: ["document"],
  config,

  example: {
    language: "de",
    title: "Öffnungszeiten ändern",
    number: "SOP-07",
    version: "1.1",
    on: "2026-05-01",
    owner: "Jonas Falk",
    approver: "Mira Sommer",
    purpose:
      "Eine Änderung soll **überall am selben Tag** ankommen: an der Tür, auf der Website und in den Kartendiensten.",
    scope: "Für alle, die Öffnungszeiten ändern, auch für Feiertage und einzelne Tage.",
    needed: ["Zugang zur Website", "Zugang zu den Kartendiensten", "Aufsteller aus dem Lager"],
    steps: [
      {
        title: "Neue Zeiten abstimmen",
        text: "Mit Mira klären, ab wann sie gelten und ob genug Leute eingeteilt sind.",
        who: "Jonas",
        warning: "",
      },
      {
        title: "Website ändern",
        text: "Unter **Kontakt** und in der Fußzeile. Danach die Seite einmal am Telefon ansehen.",
        who: "Aylin",
        warning:
          "Erst speichern, wenn das Datum stimmt: Die Änderung ist sofort für alle sichtbar.",
      },
      {
        title: "Kartendienste ändern",
        text: "Einzelne Tage als Sonderzeiten eintragen, nicht als neue Zeiten.",
        who: "Aylin",
        warning: "",
      },
    ],
    changes: [{ version: "1.1", on: "2026-05-01", text: "Kartendienste ergänzt" }],
  },
  start: ({ language, record, today }) => {
    const sections = sectionsOf(record?.text ?? []);
    const numbered = sections
      .map(({ blocks, points }) =>
        blocks.some(({ type }) => type === "numberedListItem") ? points : [],
      )
      .find((points) => points.length);
    const steps = numbered
      ? numbered.map((point) => ({ title: shorten(point, 120), text: "" }))
      : sections
          .filter(({ title }) => title)
          .map(({ title, paragraphs, points }) => ({
            title: shorten(title, 120),
            text: shorten([...paragraphs, ...points].join(" "), 700),
          }));
    return {
      language,
      title: (record?.title ?? "").slice(0, 90),
      version: "1.0",
      on: today,
      purpose: shorten(sections[0]?.paragraphs.join(" ") ?? "", 700),
      steps: steps.slice(0, 30).map((step) => ({ ...step, who: "", warning: "" })),
    };
  },
  component: ({ config }) => <Procedure {...config} />,
});

function Procedure(props: z.output<typeof config>) {
  const { title, number, version, on, owner, approver, purpose, scope, needed, steps, changes } =
    props;
  const { t, day } = useAsset();
  const { color, on: ink, accent } = useColors();

  return (
    <Sheet
      kicker={[t("Arbeitsanweisung", "Procedure"), number].filter(Boolean).join(" ")}
      title={title}
      facts={[
        ["Version", version],
        [t("Gültig ab", "Valid from"), on && day(on, "long")],
        [t("Verantwortlich", "Responsible"), owner],
        [t("Freigegeben von", "Approved by"), approver],
      ]}
      footer={[number, title, version && `Version ${version}`].filter(Boolean).join(" · ")}
    >
      <Row style={{ gap: 24 }}>
        {(
          [
            [t("Zweck", "What it is for"), purpose],
            [t("Wann und für wen", "When and for whom"), scope],
          ] as const
        ).map(
          ([title, words]) =>
            words && (
              <Box key={title} style={{ flex: 1 }}>
                <Text style={{ fontWeight: 600, color: accent, marginBottom: 2 }}>{title}</Text>
                <P>{words}</P>
              </Box>
            ),
        )}
      </Row>
      {needed.some(Boolean) && (
        <Row together style={{ flexWrap: "wrap", gap: 6, marginTop: 6, alignItems: "center" }}>
          <Text style={{ fontWeight: 600, marginRight: 4 }}>{t("Man braucht", "You need")}</Text>
          {needed.filter(Boolean).map((each, index) => (
            <Text
              key={String(index)}
              style={{
                borderWidth: 0.7,
                borderColor: LINE,
                borderRadius: 4,
                paddingVertical: 3,
                paddingHorizontal: 8,
                fontSize: 8.5,
                lineHeight: 1.3,
              }}
            >
              {each}
            </Text>
          ))}
        </Row>
      )}
      {steps.length > 0 && <Heading>{t("Schritte", "Steps")}</Heading>}
      {steps.map(({ title, text, who, warning }, index) => (
        <Row key={String(index)} together style={{ gap: 14 }}>
          <Box style={{ width: 24, alignItems: "center" }}>
            {index < steps.length - 1 && (
              <Box
                style={{
                  position: "absolute",
                  top: 24,
                  bottom: 0,
                  left: 11.4,
                  width: 1.2,
                  backgroundColor: LINE,
                }}
              />
            )}
            <Box
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: color,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 9.5, lineHeight: 1.2, fontWeight: 700, color: ink }}>
                {index + 1}
              </Text>
            </Box>
          </Box>
          <Box style={{ flex: 1, paddingTop: 3, paddingBottom: 15 }}>
            <Row style={{ justifyContent: "space-between", gap: 12 }}>
              <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 1.4, fontWeight: 600 }}>
                {title}
              </Text>
              {who && <Text style={{ maxWidth: 130, color: GREY }}>{who}</Text>}
            </Row>
            {text && (
              <Text style={{ marginTop: 2 }}>
                <Inline>{text}</Inline>
              </Text>
            )}
            {warning && (
              <Note tone="waiting" title={t("Achtung", "Mind this")}>
                {warning}
              </Note>
            )}
          </Box>
        </Row>
      ))}
      {changes.length > 0 && <Heading>{t("Änderungen", "Changes")}</Heading>}
      {changes.length > 0 && (
        <Table
          columns={[
            { title: "Version", width: 60 },
            { title: t("Datum", "Date"), width: 80 },
            { title: t("Was sich geändert hat", "What has changed") },
          ]}
          rows={changes.map(({ version, on, text }) => [version, on && day(on), text])}
        />
      )}
      {approver && <Signatures people={[{ name: approver, role: t("Freigabe", "Approval") }]} />}
    </Sheet>
  );
}
