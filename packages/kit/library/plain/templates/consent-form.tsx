import { Columns, Heading, P, Points, Sheet, Signatures, Small, Table } from "@unite/design";
import {
  Box,
  day,
  defineTemplate,
  flag,
  language,
  line,
  Rect,
  Svg,
  text,
  useAsset,
  z,
} from "@unite/kit";

const config = z.strictObject({
  language: language(),
  topic: line({ en: "Topic of the interview", de: "Thema des Interviews" }, { max: 90 }),
  day: day({ en: "Date", de: "Datum" }),
  interviewer: line({ en: "Who asks", de: "Wer fragt" }, { max: 60 }),
  purpose: text({ en: "What it is for", de: "Wofür das Gespräch ist" }, { max: 500 }),
  video: flag({ en: "With video", de: "Mit Video" }),
  access: line({ en: "Who gets the recording", de: "Wer die Aufnahme bekommt" }, { max: 140 }),
  deletedOn: day({ en: "Recording is deleted by", de: "Aufnahme wird gelöscht bis" }),
  thanks: line(
    { en: "Thank-you for taking part", de: "Dankeschön für die Teilnahme" },
    { max: 90 },
  ),
  minor: flag({ en: "The person is a minor", de: "Die Person ist minderjährig" }),
});

export default defineTemplate({
  name: { en: "Consent to a recording", de: "Einverständnis zur Aufnahme" },
  description: {
    en: "Somebody agrees that an interview is recorded, and decides what may happen with it.",
    de: "Jemand stimmt zu, dass ein Interview aufgenommen wird, und entscheidet, was damit geschehen darf.",
  },
  records: ["contact", "meeting"],
  config,
  example: {
    language: "de",
    topic: "Einkaufen am Hafen",
    day: "2026-03-09",
    interviewer: "Aylin Berger",
    purpose:
      "Wir möchten verstehen, warum Menschen am Hafen einkaufen und was sie davon abhält. Das Gespräch dauert etwa 20 Minuten. Die Aufnahme hilft uns, nichts falsch wiederzugeben.",
    video: true,
    access: "Nur Aylin Berger und Jonas Falk von Studio Nordlicht",
    deletedOn: "2026-06-30",
    thanks: "Gutschein über 15 €",
    minor: false,
  },
  start: ({ record, language, today }) => ({
    language,
    topic: record?.type === "meeting" ? record.title.slice(0, 90) : "",
    day: String(
      (record?.type === "meeting" && (record.fields.startsAt ?? record.fields.on)) || today,
    ).slice(0, 10),
  }),
  component: ({ config }) => <Consent {...config} />,
});

const Empty = () => (
  <Svg viewBox="0 0 20 20" width={12} height={12} style={{ marginHorizontal: "auto" }}>
    <Rect
      x={1}
      y={1}
      width={18}
      height={18}
      rx={3}
      fill="none"
      stroke="#62626c"
      strokeWidth={1.4}
    />
  </Svg>
);

function Consent(props: z.output<typeof config>) {
  const { topic, interviewer, purpose, video, access, deletedOn, thanks, minor } = props;
  const { record, own, t, day } = useAsset();
  const name = record?.type === "contact" ? record.contact?.name : "";
  const choices = t(
    `Der **Ton** des Gesprächs darf aufgenommen werden.
${video ? "Das **Bild** darf aufgenommen werden." : ""}
Das Gesagte darf **ohne meinen Namen** zitiert werden.
Das Gesagte darf **mit meinem Namen** zitiert werden.
Ausschnitte der Aufnahme dürfen **intern vorgespielt** werden.
Ich darf für **weitere Gespräche** kontaktiert werden.`,
    `The **sound** of the conversation may be recorded.
${video ? "The **picture** may be recorded." : ""}
What I say may be quoted **without my name**.
What I say may be quoted **with my name**.
Parts of the recording may be **played internally**.
I may be contacted for **further conversations**.`,
  );
  const until = deletedOn && day(deletedOn, "long");
  const handling = t(
    `${access && `Zugang: ${access}`}
${until && `Sie wird spätestens am ${until} gelöscht.`}
Sie wird nicht verkauft und nicht veröffentlicht.
${thanks && `Dankeschön: ${thanks}`}`,
    `${access && `Access: ${access}`}
${until && `It is deleted by ${until} at the latest.`}
It is neither sold nor published.
${thanks && `Thank-you: ${thanks}`}`,
  );
  const rights = t(
    `Die Teilnahme ist freiwillig. Ich kann jederzeit abbrechen oder eine Frage auslassen.
Ich kann mein Einverständnis jederzeit für die Zukunft widerrufen, ohne Nachteile.
Ich kann Auskunft, Berichtigung und Löschung verlangen und mich bei der Datenschutzbehörde beschweren.`,
    `Taking part is voluntary. I can stop at any time or skip a question.
I can withdraw my consent for the future at any time, without any disadvantage.
I can ask for access, correction and deletion, and complain to the data protection authority.`,
  );
  return (
    <Sheet
      title={
        video
          ? t("Einverständnis zur Ton- und Videoaufnahme", "Consent to sound and video recording")
          : t("Einverständnis zur Tonaufnahme", "Consent to sound recording")
      }
      facts={[
        [t("Thema", "Topic"), topic],
        [t("Datum", "Date"), props.day && day(props.day, "long")],
        [t("Gespräch mit", "Interviewer"), interviewer],
      ]}
    >
      {purpose.trim() && <Heading level={2}>{t("Worum es geht", "What it is about")}</Heading>}
      <P>{purpose}</P>
      <Box together>
        <Heading level={2}>{t("Was ich erlaube", "What I allow")}</Heading>
        <Table
          columns={[
            { title: t("Bitte in jeder Zeile ankreuzen", "Please tick one box in each line") },
            { title: t("Ja", "Yes"), width: 40, align: "center" },
            { title: t("Nein", "No"), width: 40, align: "center" },
          ]}
          rows={choices
            .split("\n")
            .filter(Boolean)
            .map((choice) => [choice, <Empty key="yes" />, <Empty key="no" />])}
        />
      </Box>
      <Box together>
        <Columns gap={24}>
          <Box>
            <Heading level={2}>
              {t("Was mit der Aufnahme geschieht", "What happens to the recording")}
            </Heading>
            <Points items={handling.split("\n")} />
          </Box>
          <Box>
            <Heading level={2}>{t("Meine Rechte", "My rights")}</Heading>
            <Points items={rights.split("\n")} />
          </Box>
        </Columns>
        <Small>{`${t("Verantwortlich", "Responsible")}: ${[own.name, ...own.address, own.email, own.phone].filter(Boolean).join(", ")}`}</Small>
      </Box>
      <Signatures
        people={[
          { name: name || t("Teilnehmende Person", "Participant") },
          {
            name: minor
              ? t("Erziehungsberechtigte Person", "Parent or guardian")
              : interviewer || own.name,
          },
        ]}
      />
    </Sheet>
  );
}
