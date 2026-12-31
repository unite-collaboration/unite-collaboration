import {
  type Block,
  type BlockLooks,
  Blocks,
  Box,
  type Buyer,
  defineDesignSystem,
  Image,
  Inline,
  type Item,
  mix,
  mm,
  onColor,
  Page,
  PageNumber,
  Path,
  type ProposalContent,
  QrCode,
  Rect,
  Row,
  readable,
  type Style,
  type Sums as SumsOf,
  Svg,
  Text,
  useAsset,
} from "@unite/kit";
import { Children, type ReactNode } from "react";
import regular from "./fonts/Inter-400Regular.ttf";
import italic from "./fonts/Inter-400Regular_Italic.ttf";
import medium from "./fonts/Inter-500Medium.ttf";
import semibold from "./fonts/Inter-600SemiBold.ttf";
import bold from "./fonts/Inter-700Bold.ttf";

/* Calm paper for everyday business: one font, much white, thin lines, and one colour, which is the one of the company. */

export const INK = "#17171c";
export const GREY = "#62626c";
export const LINE = "#dcdce1";
export const SOFT = "#f5f5f7";
const BLUE = "#2f5bd8";
const [LEFT, RIGHT] = [mm(25), mm(20)];
const strong = { fontWeight: 600 };

const tones = {
  good: { ink: "#1b6e3c", soft: "#e6f4ea" },
  busy: { ink: "#2350b8", soft: "#e8eefb" },
  waiting: { ink: "#8a5300", soft: "#fdf1dc" },
  bad: { ink: "#b3261e", soft: "#fbe9e7" },
  idle: { ink: GREY, soft: SOFT },
};
export type Tone = keyof typeof tones;

/** The colour of the company, once as it is and once so that words can be read in it. */
export function useColors() {
  const { own } = useAsset();
  const color = own.color || BLUE;
  return { color, accent: readable(color), pale: mix(color, "#ffffff", 0.91), on: onColor(color) };
}

/** The logo, or the name if there is none. */
export function Brand({ height = 30, size = 15 }: { height?: number; size?: number }) {
  const { own } = useAsset();
  if (own.logo)
    return (
      <Image
        src={own.logo}
        style={{ height, maxWidth: 170, objectFit: "contain", objectPosition: "0% 50%" }}
      />
    );
  return (
    <Text style={{ fontSize: size, fontWeight: 700, letterSpacing: -0.2, lineHeight: 1.2 }}>
      {own.name}
    </Text>
  );
}

function Legal({ left }: { left: number }) {
  const { own, t } = useAsset();
  const columns = [
    [own.name, ...own.address],
    [
      [own.registerNumber, own.registerCourt].filter(Boolean).join(", "),
      own.vatId && `UID ${own.vatId}`,
      own.taxNumber && `${t("Steuernummer", "Tax number")} ${own.taxNumber}`,
    ],
    [own.email, own.phone, own.website],
  ].map((lines) => lines.filter(Boolean));
  return (
    <Box
      fixed
      style={{
        position: "absolute",
        left,
        right: RIGHT,
        bottom: mm(9),
        height: mm(21),
        borderTopWidth: 0.6,
        borderColor: LINE,
        paddingTop: mm(3),
      }}
    >
      <Row style={{ gap: 14 }}>
        {columns.map((lines, index) => (
          <Box key={String(index)} style={{ flex: 1 }}>
            {lines.map((line) => (
              <Text key={line} style={{ fontSize: 7.2, color: GREY, lineHeight: 1.4 }}>
                {line}
              </Text>
            ))}
          </Box>
        ))}
      </Row>
    </Box>
  );
}

export interface LetterProps {
  title: string;
  subtitle?: string;
  to?: Pick<Buyer, "name" | "person" | "address"> | null;
  facts?: [label: string, value: string | false | null | undefined][];
  /** At the top right, such as that it is a draft. */
  mark?: string;
  children?: ReactNode;
}
/** A letter for an envelope with a window, with all that has to be on it by law at the lower end. Goes on for as long as it takes. */
export function Letter({ title, subtitle = "", to, facts = [], mark = "", children }: LetterProps) {
  const { own, t } = useAsset();
  const shown = facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <Page
      style={{
        ...page,
        paddingTop: mm(20),
        paddingLeft: LEFT,
        paddingRight: RIGHT,
        paddingBottom: mm(38),
      }}
    >
      <Row
        style={{
          position: "absolute",
          top: mm(15),
          left: LEFT,
          right: RIGHT,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brand />
        <Text style={{ fontSize: 13, ...strong, color: GREY }}>{mark}</Text>
      </Row>
      <Row
        style={{
          marginTop: mm(22),
          minHeight: mm(42),
          justifyContent: "space-between",
          marginBottom: mm(4),
        }}
      >
        <Box style={{ width: mm(82) }}>
          <Text style={{ fontSize: 6.8, color: GREY, marginBottom: mm(4) }}>
            {[own.name, ...own.address].filter(Boolean).join(" · ")}
          </Text>
          {to && (
            <Box style={{ gap: 0.5 }}>
              <Text style={{ fontSize: 10, ...strong }}>{to.name}</Text>
              {to.person && to.person !== to.name && (
                <Text style={{ fontSize: 10 }}>{`${t("z. H.", "Attn.")} ${to.person}`}</Text>
              )}
              {to.address.map((line, index) => (
                <Text key={String(index)} style={{ fontSize: 10 }}>
                  {line}
                </Text>
              ))}
            </Box>
          )}
        </Box>
        <Box style={{ width: mm(70), gap: 3.5, paddingTop: 1 }}>
          {shown.map(([label, value]) => (
            <Row key={label} style={{ justifyContent: "space-between", gap: 10 }}>
              <Text style={{ fontSize: 8.5, color: GREY, maxWidth: mm(38) }}>{label}</Text>
              <Text style={{ textAlign: "right", flex: 1 }}>{value}</Text>
            </Row>
          ))}
        </Box>
      </Row>
      <Text style={{ fontSize: 18, fontWeight: 700, letterSpacing: -0.3, lineHeight: 1.2 }}>
        {title}
      </Text>
      {subtitle && <Text style={{ fontSize: 11, color: GREY, marginTop: 4 }}>{subtitle}</Text>}
      <Box style={{ marginTop: 14 }}>{children}</Box>
      <Legal left={LEFT} />
      <PageNumber
        unlessSingle
        format={t("Seite {page} von {pages}", "Page {page} of {pages}")}
        style={{ position: "absolute", bottom: mm(5), right: RIGHT, fontSize: 7.2, color: GREY }}
      />
    </Page>
  );
}
const page: Style = { fontSize: 9.5, lineHeight: 1.5, color: INK };

export interface SheetProps {
  /** A few words above the title, such as what kind of paper it is. */
  kicker?: string;
  title: string;
  lead?: string;
  facts?: [label: string, value: string | false | null | undefined][];
  orientation?: "portrait" | "landscape";
  /** At the lower end on the left. The name of the company if it is left out. */
  footer?: string;
  /** All of it has to fit on one page. */
  single?: boolean;
  children?: ReactNode;
}
/** An ordinary page: a title, a line of facts, and whatever comes below. Goes on for as long as it takes. */
export function Sheet({
  kicker = "",
  title,
  lead = "",
  facts = [],
  orientation = "portrait",
  footer,
  single = false,
  children,
}: SheetProps) {
  const { own, t } = useAsset();
  const { accent, color } = useColors();
  const side = mm(20);
  return (
    <Page
      orientation={orientation}
      single={single}
      style={{ ...page, paddingTop: mm(18), paddingHorizontal: side, paddingBottom: mm(20) }}
    >
      <Row style={{ justifyContent: "space-between", alignItems: "center", marginBottom: mm(11) }}>
        <Brand height={24} size={11} />
        <Box style={{ width: 26, height: 4, borderRadius: 2, backgroundColor: color }} />
      </Row>
      {kicker && (
        <Text style={{ fontSize: 9, ...strong, color: accent, marginBottom: 4 }}>{kicker}</Text>
      )}
      <Text style={{ fontSize: 23, fontWeight: 700, letterSpacing: -0.5, lineHeight: 1.18 }}>
        {title}
      </Text>
      {lead && (
        <Text
          style={{ fontSize: 11.5, color: GREY, marginTop: 7, lineHeight: 1.45, maxWidth: mm(150) }}
        >
          <Inline>{lead}</Inline>
        </Text>
      )}
      <Facts items={facts} />
      <Box style={{ marginTop: 16 }}>{children}</Box>
      <Row
        fixed
        style={{
          position: "absolute",
          left: side,
          right: side,
          bottom: mm(9),
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontSize: 7.5, color: GREY, lineHeight: 1.21 }}>
          {footer ?? [own.name, own.website].filter(Boolean).join(" · ")}
        </Text>
      </Row>
      <PageNumber
        unlessSingle
        format={t("Seite {page} von {pages}", "Page {page} of {pages}")}
        style={{ position: "absolute", bottom: mm(9), right: side, fontSize: 7.5, color: GREY }}
      />
    </Page>
  );
}

/** Label and value next to each other, in a line between two others. Empty ones are left out. */
export function Facts({
  items,
}: {
  items: [label: string, value: string | false | null | undefined][];
}) {
  const shown = items.filter((item): item is [string, string] => Boolean(item[1]));
  if (!shown.length) return null;
  return (
    <Row
      style={{
        flexWrap: "wrap",
        marginTop: 14,
        paddingVertical: 9,
        borderTopWidth: 0.6,
        borderBottomWidth: 0.6,
        borderColor: LINE,
        rowGap: 8,
      }}
    >
      {shown.map(([label, value]) => (
        <Box
          key={label}
          style={{
            width: shown.length % 3 === 0 ? "33.33%" : shown.length === 2 ? "50%" : "25%",
            paddingRight: 10,
          }}
        >
          <Text style={{ fontSize: 7.8, color: GREY }}>{label}</Text>
          <Text style={{ fontWeight: 500 }}>{value}</Text>
        </Box>
      ))}
    </Row>
  );
}

/** Never alone at the end of a page. */
export function Heading({
  level = 1,
  /** How much of what comes next has to be on the same page. More than usual above a table. */
  ahead = 66,
  children,
}: {
  level?: 1 | 2 | 3;
  ahead?: number;
  children: ReactNode;
}) {
  const [size, above, below] = { 1: [14, 18, 6], 2: [11.5, 13, 4], 3: [9.5, 9, 2] }[level] as [
    number,
    number,
    number,
  ];
  return (
    <Text
      ahead={ahead}
      style={{
        fontSize: size,
        ...strong,
        letterSpacing: level === 1 ? -0.2 : 0,
        lineHeight: 1.3,
        marginTop: above,
        marginBottom: below,
      }}
    >
      {children}
    </Text>
  );
}
/** A paragraph, or several if there are empty lines in it. `**bold**`, `*italic*` and links work. */
export function P({ children, style }: { children: string; style?: Style }) {
  const parts = children.split(/\n\s*\n/).filter((part) => part.trim());
  return parts.map((part, index) => (
    <Text key={String(index)} orphans={2} widows={2} style={{ marginBottom: 7, ...style }}>
      <Inline>{part.trim()}</Inline>
    </Text>
  ));
}
/** What is less important, small and grey. */
export function Small({ children, style }: { children: ReactNode; style?: Style }) {
  return (
    <Text style={{ fontSize: 8, color: GREY, ...style }}>
      {typeof children === "string" ? <Inline>{children}</Inline> : children}
    </Text>
  );
}

function Entry({
  mark,
  children,
  inside,
}: {
  mark: ReactNode;
  children: ReactNode;
  inside?: ReactNode;
}) {
  return (
    <Row together={!inside} style={{ marginBottom: 3.5 }}>
      <Box style={{ width: 16, flexShrink: 0 }}>{mark}</Box>
      <Box style={{ flex: 1 }}>
        <Text>{children}</Text>
        {inside && <Box style={{ marginTop: 3.5 }}>{inside}</Box>}
      </Box>
    </Row>
  );
}
const Bullet = () => {
  const { color } = useColors();
  return (
    <Box
      style={{
        width: 4.5,
        height: 4.5,
        borderRadius: 2.25,
        backgroundColor: color,
        marginTop: 5,
        marginLeft: 1.5,
      }}
    />
  );
};
const Tick = ({ isDone }: { isDone: boolean }) => {
  const { accent } = useColors();
  return (
    <Svg viewBox="0 0 20 20" width={10} height={10} style={{ marginTop: 2 }}>
      <Rect
        x={1}
        y={1}
        width={18}
        height={18}
        rx={4}
        fill={isDone ? accent : "none"}
        stroke={isDone ? accent : "#9a9aa4"}
        strokeWidth={1.6}
      />
      {isDone && <Path d="M5.5 10.5l3 3 6-7" stroke="#ffffff" strokeWidth={2.2} fill="none" />}
    </Svg>
  );
};
/** A list with bullets, with numbers, or with boxes to tick. Empty entries are left out. */
export function Points({
  items,
  kind = "bullet",
}: {
  items: readonly (string | { text: string; done?: boolean })[];
  kind?: "bullet" | "number" | "check";
}) {
  const { accent } = useColors();
  const shown = items
    .map((item) => (typeof item === "string" ? { text: item, done: false } : item))
    .filter(({ text }) => text.trim());
  return (
    <Box style={{ marginBottom: 6 }}>
      {shown.map(({ text, done = false }, index) => (
        <Entry
          key={String(index)}
          mark={
            kind === "bullet" ? (
              <Bullet />
            ) : kind === "check" ? (
              <Tick isDone={done} />
            ) : (
              <Text style={{ ...strong, color: accent }}>{`${index + 1}.`}</Text>
            )
          }
        >
          <Inline>{text}</Inline>
        </Entry>
      ))}
    </Box>
  );
}

export interface Column {
  title: string;
  /** In points. Without one, it shares what is left. */
  width?: number;
  /** How much of what is left it takes, compared with the others. */
  share?: number;
  align?: "left" | "right" | "center";
}
/** The titles of a table, one row and what it adds up to, which stay together. */
const ONE_ROW = 200;
/** Its head is on every page it goes on to, and no row is ever split. */
export function Table({
  columns,
  rows,
  total,
  size = 9,
  foot,
}: {
  columns: Column[];
  rows: ReactNode[][];
  total?: ReactNode[];
  size?: number;
  /** Below the last row and on the same page, such as what it adds up to. */
  foot?: ReactNode;
}) {
  const cell = (content: ReactNode, index: number, style: Style = {}) => {
    const { width, share = 1, align = "left" } = columns[index] as Column;
    const isWords = ["string", "number"].includes(typeof content);
    return (
      <Box key={String(index)} style={width ? { width, flexShrink: 0 } : { flex: share }}>
        {isWords ? (
          <Text style={{ textAlign: align, fontSize: size, ...style }}>
            {typeof content === "string" ? <Inline>{content}</Inline> : content}
          </Text>
        ) : (
          content
        )}
      </Box>
    );
  };
  return (
    <>
      {/* The titles never stand alone at the end of a page. */}
      <Box ahead={foot && rows.length === 1 ? ONE_ROW : 60} />
      {/* A margin below would count as part of it, and send all of it to the next page. */}
      <Box style={{ marginTop: 6, paddingBottom: foot ? 0 : 6 }}>
        <Row fixed style={{ gap: 10, paddingBottom: 5, borderBottomWidth: 0.9, borderColor: INK }}>
          {columns.map(({ title }, index) => cell(title, index, { fontSize: 7.8, color: GREY }))}
        </Row>
        {rows.map((row, index) => (
          <Box key={String(index)} together>
            <Row style={{ gap: 10, paddingVertical: 5, borderBottomWidth: 0.6, borderColor: LINE }}>
              {columns.map((_, at) => cell(row[at] ?? "", at))}
            </Row>
            {index === rows.length - 1 && foot}
          </Box>
        ))}
        {total && (
          <Row together style={{ gap: 10, paddingVertical: 7 }}>
            {columns.map((_, at) => cell(total[at] ?? "", at, strong))}
          </Row>
        )}
      </Box>
    </>
  );
}

/** What is sold, as it is on invoices and proposals. */
export function Items({
  items,
  hasTax,
  currency,
  start = 0,
  sums,
}: {
  items: readonly Item[];
  hasTax: boolean;
  currency: string;
  start?: number;
  /** What it adds up to. It never stands alone on a page. */
  sums?: ReactNode;
}) {
  const { t, money, number, percent } = useAsset();
  const columns: Column[] = [
    { title: t("Pos.", "No."), width: 18 },
    { title: t("Beschreibung", "Description") },
    { title: t("Menge", "Quantity"), width: 62, align: "right" },
    { title: t("Einzelpreis", "Unit price"), width: 72, align: "right" },
    ...(hasTax ? [{ title: t("USt", "VAT"), width: 32, align: "right" } as const] : []),
    { title: t("Betrag", "Amount"), width: 76, align: "right" },
  ];
  const rows = items.map((item, index) => [
    <Text key="number" style={{ color: GREY, fontSize: 9 }}>
      {start + index + 1}
    </Text>,
    <Box key="title">
      <Text style={{ ...strong, fontSize: 9 }}>{item.title}</Text>
      {item.description.trim() && (
        <Text style={{ fontSize: 8.3, color: GREY, lineHeight: 1.45 }}>
          {item.description.trim()}
        </Text>
      )}
      {item.maxQuantity ? (
        <Text
          style={{ fontSize: 8.3, color: GREY }}
        >{`${t("höchstens", "at most")} ${[number(item.maxQuantity), item.unit].filter(Boolean).join(" ")}`}</Text>
      ) : null}
    </Box>,
    [number(item.quantity), item.unit].filter(Boolean).join(" "),
    money(item.unitPrice, currency),
    ...(hasTax ? [percent(item.taxRate)] : []),
    money(item.net, currency),
  ]);
  return <Table columns={columns} rows={rows} foot={sums} />;
}

/** One line of a sum, on the right side of the page. */
export function Sum({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <Row
      together
      style={{
        marginLeft: "46%",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: isLast ? 6 : 2,
        ...(isLast && { borderTopWidth: 0.9, borderColor: INK, marginTop: 4 }),
      }}
    >
      <Text style={{ ...(isLast ? { ...strong, fontSize: 11 } : { color: GREY }) }}>{label}</Text>
      <Text
        style={{ ...(isLast && { ...strong, fontSize: 11 }), textAlign: "right", flexShrink: 0 }}
      >
        {value}
      </Text>
    </Row>
  );
}
/** What it adds up to, with the discount and each rate of tax. */
export function Sums({
  sums,
  hasTax,
  currency,
  title,
}: {
  sums: SumsOf;
  hasTax: boolean;
  currency: string;
  title?: string;
}) {
  const { t, money, percent } = useAsset();
  const { discount, discountPercent, net, taxes, gross } = sums;
  return (
    <Box together style={{ marginTop: 4 }}>
      {discount !== 0 && (
        <Sum label={t("Summe", "Subtotal")} value={money(net + discount, currency)} />
      )}
      {discount !== 0 && (
        <Sum
          label={`${t("Rabatt", "Discount")} ${percent(discountPercent)}`}
          value={money(-discount, currency)}
        />
      )}
      {hasTax && <Sum label={t("Nettobetrag", "Net amount")} value={money(net, currency)} />}
      {hasTax &&
        taxes.map(({ rate, net: part, tax }) => (
          <Sum
            key={rate}
            label={`${t("USt", "VAT")} ${percent(rate)}${taxes.length > 1 ? ` ${t("auf", "on")} ${money(part, currency)}` : ""}`}
            value={money(tax, currency)}
          />
        ))}
      <Sum label={title ?? t("Gesamtbetrag", "Total")} value={money(gross, currency)} isLast />
    </Box>
  );
}
/** All prices of a proposal: what is charged once, and apart from it what comes again and again. */
export function Prices({ proposal }: { proposal: ProposalContent }) {
  const { t } = useAsset();
  const names = {
    once: t("Einmalig", "Once"),
    monthly: t("Monatlich", "Every month"),
    quarterly: t("Vierteljährlich", "Every quarter"),
    yearly: t("Jährlich", "Every year"),
  };
  const isPlain = proposal.groups.every(({ rhythm }) => rhythm === "once");
  let count = 0;
  return (
    <Box>
      {proposal.groups.map((group) => {
        const start = count;
        count += group.items.length;
        return (
          <Box key={group.rhythm}>
            {!isPlain && (
              // One row and its sum stay together, so there has to be room for both.
              <Heading level={2} ahead={group.items.length > 1 ? 96 : ONE_ROW}>
                {names[group.rhythm]}
              </Heading>
            )}
            <Items
              items={group.items}
              hasTax={proposal.hasTax}
              currency={proposal.currency}
              start={start}
              sums={<Sums sums={group} hasTax={proposal.hasTax} currency={proposal.currency} />}
            />
          </Box>
        );
      })}
      {proposal.taxNote && <Small>{`${proposal.taxNote}.`}</Small>}
    </Box>
  );
}
/** The account to pay to, with a code for the apps of banks. */
export function Payment({
  code,
  reference,
  children = "",
}: {
  code: string;
  reference: string /** What to do, above the account. */;
  children?: string;
}) {
  const { own, t } = useAsset();
  if (!own.iban) return null;
  const rows = [
    ["IBAN", own.iban.replace(/(.{4})(?=.)/g, "$1 ")],
    ["BIC", own.bic],
    [t("Verwendungszweck", "Payment reference"), reference],
  ].filter(([, value]) => value);
  return (
    <Row together style={{ justifyContent: "space-between", gap: 20, marginTop: 10 }}>
      <Box style={{ gap: 3, flex: 1 }}>
        {children && <Text style={{ marginBottom: 4 }}>{children}</Text>}
        {rows.map(([label, value]) => (
          <Row key={label} style={{ gap: 8 }}>
            <Text style={{ width: 96, flexShrink: 0, color: GREY }}>{label}</Text>
            <Text style={strong}>{value}</Text>
          </Row>
        ))}
      </Box>
      {code && (
        <Box style={{ alignItems: "center", gap: 3, width: 110 }}>
          <QrCode value={code} size={66} />
          <Text style={{ fontSize: 6.5, color: GREY, textAlign: "center" }}>
            {t("Mit der App Ihrer Bank scannen", "Scan with the app of your bank")}
          </Text>
        </Box>
      )}
    </Row>
  );
}

/** A box that stands out, for what nobody should miss. */
export function Note({
  title = "",
  tone,
  children,
}: {
  title?: string;
  tone?: Tone;
  children?: ReactNode;
}) {
  const { accent, pale } = useColors();
  const { ink, soft } = tone ? tones[tone] : { ink: accent, soft: pale };
  return (
    <Box
      together
      style={{
        backgroundColor: soft,
        borderRadius: 6,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginVertical: 7,
      }}
    >
      {title && (
        <Text style={{ ...strong, color: ink, marginBottom: children ? 2 : 0 }}>{title}</Text>
      )}
      {typeof children === "string" ? (
        <Text>
          <Inline>{children}</Inline>
        </Text>
      ) : (
        children
      )}
    </Box>
  );
}
/** What somebody said, with their name. */
export function Quote({ words, name = "" }: { words: string; name?: string }) {
  const { color } = useColors();
  return (
    <Box
      together
      style={{ borderLeftWidth: 2.5, borderColor: color, paddingLeft: 11, marginVertical: 7 }}
    >
      <Text style={{ fontSize: 10.5, fontStyle: "italic" }}>{words}</Text>
      {name && <Text style={{ fontSize: 8, color: GREY, marginTop: 3 }}>{name}</Text>}
    </Box>
  );
}
/** Up to four next to each other, of the same width. */
export function Columns({
  children,
  gap = 16,
  shares,
}: {
  children: ReactNode;
  gap?: number;
  shares?: number[];
}) {
  return (
    <Row together style={{ gap, marginBottom: 6 }}>
      {Children.toArray(children).map((child, index) => (
        <Box key={String(index)} style={{ flex: shares?.[index] ?? 1 }}>
          {child}
        </Box>
      ))}
    </Row>
  );
}
/** A frame with a title, for what belongs together. */
export function Card({
  title = "",
  tone,
  children,
}: {
  title?: string;
  tone?: Tone;
  children?: ReactNode;
}) {
  return (
    <Box
      together
      style={{
        borderWidth: 0.7,
        borderColor: LINE,
        borderRadius: 6,
        padding: 11,
        marginBottom: 8,
        flexGrow: 1,
        ...(tone && { backgroundColor: tones[tone].soft, borderColor: tones[tone].soft }),
      }}
    >
      {title && (
        <Text style={{ ...strong, marginBottom: 4, ...(tone && { color: tones[tone].ink }) }}>
          {title}
        </Text>
      )}
      {typeof children === "string" ? (
        <Text>
          <Inline>{children}</Inline>
        </Text>
      ) : (
        children
      )}
    </Box>
  );
}
/** Up to four large numbers, each with what it is about. */
export function Stats({
  items,
}: {
  items: readonly { value: string; label: string; note?: string }[];
}) {
  const { accent } = useColors();
  return (
    <Row together style={{ gap: 14, marginVertical: 8 }}>
      {items.map(({ value, label, note }, index) => (
        <Box
          key={String(index)}
          style={{ flex: 1, borderTopWidth: 1.5, borderColor: accent, paddingTop: 7 }}
        >
          <Text
            style={{
              fontSize: items.length > 3 ? 17 : 21,
              fontWeight: 700,
              letterSpacing: -0.5,
              lineHeight: 1.2,
            }}
          >
            {value}
          </Text>
          <Text style={{ fontSize: 8.5, marginTop: 2 }}>{label}</Text>
          {note && <Text style={{ fontSize: 7.8, color: GREY }}>{note}</Text>}
        </Box>
      ))}
    </Row>
  );
}
/** A bar that is full at 1. */
export function Meter({
  label,
  value,
  note = "",
}: {
  label: string;
  value: number;
  note?: string;
}) {
  const { accent } = useColors();
  const share = Math.min(1, Math.max(0, value));
  return (
    <Box together style={{ marginBottom: 8 }}>
      <Row style={{ justifyContent: "space-between", gap: 10, marginBottom: 3 }}>
        <Text>{label}</Text>
        <Text style={{ color: GREY, flexShrink: 0 }}>{note}</Text>
      </Row>
      <Box style={{ height: 5, borderRadius: 2.5, backgroundColor: "#e9e9ed" }}>
        <Box
          style={{
            height: 5,
            borderRadius: 2.5,
            width: `${Math.round(share * 1000) / 10}%`,
            backgroundColor: accent,
          }}
        />
      </Box>
    </Box>
  );
}
/** How something is going, as a small coloured word. */
export function Status({ tone, children }: { tone: Tone; children: string }) {
  return (
    <Row>
      <Box
        style={{
          backgroundColor: tones[tone].soft,
          borderRadius: 4,
          paddingHorizontal: 6,
          paddingVertical: 1.5,
        }}
      >
        <Text style={{ fontSize: 8, fontWeight: 500, color: tones[tone].ink }}>{children}</Text>
      </Box>
    </Row>
  );
}

const dayNumber = (day: string) =>
  Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) /
  86_400_000;
/** What happens when, as bars below months. Entries without two days are left out. */
export function Schedule({
  entries,
}: {
  entries: readonly { title: string; from: string; until: string; note?: string; tone?: Tone }[];
}) {
  const { accent } = useColors();
  const { day } = useAsset();
  const shown = entries.filter(({ from, until }) => from && until && from <= until);
  if (!shown.length) return null;
  const first = shown.map(({ from }) => from).sort()[0] as string;
  const last = shown
    .map(({ until }) => until)
    .sort()
    .at(-1) as string;
  const months: string[] = [];
  const begin = Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - 1;
  for (let at = begin; ; at++) {
    const each = `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}-01`;
    if (each > last || months.length > 36) break;
    months.push(each);
  }
  const start = dayNumber(months[0] as string);
  const end = Math.max(dayNumber(last) + 1, dayNumber(months.at(-1) as string) + 28);
  const at = (value: number) => `${Math.round(((value - start) / (end - start)) * 10_000) / 100}%`;
  const every = Math.ceil(months.length / 9);
  return (
    <Box style={{ marginVertical: 8 }}>
      <Row fixed style={{ height: 14, borderBottomWidth: 0.9, borderColor: INK }}>
        <Box style={{ width: "34%" }} />
        <Box style={{ flex: 1 }}>
          {months.map(
            (month, index) =>
              index % every === 0 && (
                <Text
                  key={month}
                  style={{
                    position: "absolute",
                    left: at(dayNumber(month)),
                    fontSize: 7.5,
                    color: GREY,
                  }}
                >{`${day(month, "month").slice(0, 3)} ${month.slice(2, 4)}`}</Text>
              ),
          )}
        </Box>
      </Row>
      {shown.map(({ title, from, until, note, tone }, index) => (
        <Row
          key={String(index)}
          together
          style={{
            alignItems: "center",
            paddingVertical: 5,
            borderBottomWidth: 0.6,
            borderColor: LINE,
          }}
        >
          <Box style={{ width: "34%", paddingRight: 10 }}>
            <Text style={{ fontSize: 8.8, fontWeight: 500 }}>{title}</Text>
            <Text style={{ fontSize: 7.5, color: GREY }}>
              {note || `${day(from)} – ${day(until)}`}
            </Text>
          </Box>
          <Box style={{ flex: 1, height: 9 }}>
            <Box
              style={{
                position: "absolute",
                top: 0,
                height: 9,
                borderRadius: 3,
                left: at(dayNumber(from)),
                width: at(
                  start + Math.max(dayNumber(until) + 1 - dayNumber(from), (end - start) / 60),
                ),
                backgroundColor: tone ? tones[tone].ink : accent,
              }}
            />
          </Box>
        </Row>
      ))}
    </Box>
  );
}
/** Lines to write on by hand. */
export function Blank({
  label,
  lines = 1,
  value = "",
}: {
  label: string;
  lines?: number;
  value?: string;
}) {
  return (
    <Box together style={{ marginBottom: 10 }}>
      <Text style={{ fontSize: 8, color: GREY }}>{label}</Text>
      {value ? (
        <Text
          style={{
            borderBottomWidth: 0.6,
            borderColor: "#9a9aa4",
            paddingBottom: 3,
            paddingTop: 2,
            fontWeight: 500,
          }}
        >
          {value}
        </Text>
      ) : (
        Array.from({ length: lines }, (_, index) => (
          <Box
            key={String(index)}
            style={{ height: 19, borderBottomWidth: 0.6, borderColor: "#9a9aa4" }}
          />
        ))
      )}
    </Box>
  );
}
/** Where people sign, two next to each other, each with a place for the day. */
export function Signatures({ people }: { people: readonly { name: string; role?: string }[] }) {
  const { t } = useAsset();
  return (
    <Row
      together
      style={{ flexWrap: "wrap", justifyContent: "space-between", rowGap: 6, marginTop: 18 }}
    >
      {people.map(({ name, role = "" }, index) => (
        <Box key={String(index)} style={{ width: "47%" }}>
          <Box style={{ height: 40, borderBottomWidth: 0.7, borderColor: INK }} />
          <Text style={{ fontSize: 7.5, color: GREY, marginTop: 3 }}>
            {t("Ort, Datum, Unterschrift", "Place, date, signature")}
          </Text>
          <Text style={{ fontWeight: 500 }}>{name}</Text>
          {role && <Text style={{ fontSize: 8.3, color: GREY }}>{role}</Text>}
        </Box>
      ))}
    </Row>
  );
}
/** A picture with a line below it. Nothing if there is none. */
export function Picture({
  src,
  caption = "",
  height = 200,
}: {
  src: string;
  caption?: string;
  height?: number;
}) {
  if (!src) return null;
  return (
    <Box together style={{ marginVertical: 7 }}>
      <Image
        src={src}
        style={{ maxHeight: height, objectFit: "contain", objectPosition: "0% 0%" }}
      />
      {caption && <Small style={{ marginTop: 3 }}>{caption}</Small>}
    </Box>
  );
}
export const Divider = () => (
  <Box style={{ height: 0.6, backgroundColor: LINE, marginVertical: 10 }} />
);

const looks: BlockLooks = {
  paragraph: (words) => (
    <Text orphans={2} widows={2} style={{ marginBottom: 7 }}>
      {words}
    </Text>
  ),
  heading: (words, level) => <Heading level={level}>{words}</Heading>,
  item: ({ kind, number, checked }, words, inside) => (
    <Entry
      mark={
        kind === "number" ? (
          <Text style={strong}>{`${number}.`}</Text>
        ) : kind === "check" ? (
          <Tick isDone={checked} />
        ) : (
          <Bullet />
        )
      }
      inside={inside}
    >
      {words}
    </Entry>
  ),
  quote: (words, inside) => (
    <Box style={{ borderLeftWidth: 2, borderColor: LINE, paddingLeft: 10, marginVertical: 5 }}>
      <Text style={{ color: GREY }}>{words}</Text>
      {inside}
    </Box>
  ),
  callout: (icon, words, inside) => (
    <Row style={{ backgroundColor: SOFT, borderRadius: 6, padding: 10, gap: 8, marginVertical: 6 }}>
      {icon && <Text>{icon}</Text>}
      <Box style={{ flex: 1 }}>
        <Text>{words}</Text>
        {inside}
      </Box>
    </Row>
  ),
  table: (rows, headRows) => (
    <Box style={{ marginVertical: 7, borderTopWidth: 0.6, borderColor: LINE }}>
      {rows.map((row, index) => (
        <Row
          key={String(index)}
          together
          style={{ borderBottomWidth: 0.6, borderColor: LINE, paddingVertical: 4.5, gap: 8 }}
        >
          {row.map((cell, at) => (
            <Box key={String(at)} style={{ flex: 1 }}>
              <Text
                style={{ fontSize: row.length > 5 ? 7.5 : 8.8, ...(index < headRows && strong) }}
              >
                {cell}
              </Text>
            </Box>
          ))}
        </Row>
      ))}
    </Box>
  ),
  code: (words) => (
    <Box style={{ backgroundColor: SOFT, borderRadius: 6, padding: 10, marginVertical: 6 }}>
      <Text style={{ fontSize: 8.3 }}>{words}</Text>
    </Box>
  ),
  divider: () => <Divider />,
  picture: (src, caption) => <Picture src={src} caption={caption} height={300} />,
};
/** A text from unite, such as `record.text`, with its headings, lists, tables and pictures. */
export const RecordText = ({ blocks }: { blocks: readonly Block[] }) => (
  <Blocks blocks={blocks} looks={looks} />
);

function Specimen() {
  const { t, own } = useAsset();
  return (
    <>
      <Sheet
        kicker="Plain"
        title={t("Ruhiges Papier für jeden Tag", "Calm paper for every day")}
        lead={t(
          "Eine Schrift, viel Weiß, dünne Linien und eine Farbe: die der Firma.",
          "One font, much white, thin lines and one colour: the one of the company.",
        )}
        facts={[
          ["Heading", "14 / 11,5 / 9,5"],
          ["P", "9,5"],
          ["Small", "8"],
          [t("Farbe", "Colour"), own.color || BLUE],
        ]}
      >
        <Heading>{t("Überschrift und Absatz", "Heading and paragraph")}</Heading>
        <P>
          {t(
            "Ein Absatz mit **fetten** und *schrägen* Worten und einem [Link](https://example.org). Er bricht nur zwischen Zeilen um, die zusammenbleiben dürfen.",
            "A paragraph with **bold** and *slanted* words and a [link](https://example.org). It breaks only between lines that may be apart.",
          )}
        </P>
        <Columns>
          <Points items={[t("Ein Punkt", "A point"), t("Noch einer", "Another one")]} />
          <Points
            kind="number"
            items={[t("Zuerst das", "First this"), t("Dann das", "Then that")]}
          />
          <Points
            kind="check"
            items={[{ text: t("Erledigt", "Done"), done: true }, t("Offen", "Open")]}
          />
        </Columns>
        <Stats
          items={[
            { value: "128", label: t("Gespräche", "Conversations") },
            { value: "4,6", label: t("Zufriedenheit", "Satisfaction"), note: t("von 5", "of 5") },
            { value: "92 %", label: t("Würden wiederkommen", "Would come back") },
          ]}
        />
        <Table
          columns={[
            { title: t("Aufgabe", "Task") },
            { title: t("Wer", "Who"), width: 80 },
            { title: t("Stand", "Status"), width: 80 },
          ]}
          rows={[
            [
              t("Texte schreiben", "Write texts"),
              "Mia",
              <Status key="a" tone="good">
                {t("Fertig", "Done")}
              </Status>,
            ],
            [
              t("Bilder auswählen", "Choose pictures"),
              "Jon",
              <Status key="b" tone="waiting">
                {t("Wartet", "Waiting")}
              </Status>,
            ],
          ]}
        />
        <Meter label={t("Fortschritt", "Progress")} value={0.62} note="62 %" />
        <Schedule
          entries={[
            { title: t("Vorbereiten", "Prepare"), from: "2026-03-02", until: "2026-04-10" },
            { title: t("Umsetzen", "Do it"), from: "2026-04-07", until: "2026-06-19" },
          ]}
        />
        <Columns>
          <Note title={t("Hinweis", "Note")}>
            {t("Das sollte niemand übersehen.", "Nobody should miss this.")}
          </Note>
          <Quote
            words={t("„Endlich sieht alles gleich aus.“", "“At last, everything looks alike.”")}
            name="Mia"
          />
        </Columns>
        <Signatures people={[{ name: "Mia Berger" }, { name: "Jon Falk" }]} />
      </Sheet>
      <Letter
        title={t("Ein Brief", "A letter")}
        to={{ name: "Muster GmbH", person: "Jon Falk", address: ["Hauptstraße 1", "1010 Wien"] }}
        facts={[[t("Datum", "Date"), "31.01.2026"]]}
      >
        <P>
          {t(
            "Die Anschrift liegt im Fenster eines Kuverts.",
            "The address is in the window of an envelope.",
          )}
        </P>
      </Letter>
    </>
  );
}

export default defineDesignSystem({
  name: "Plain",
  description:
    "Calm paper for everyday business: one font, much white, thin lines, and the colour and logo of the company.",
  rules: [
    "Start with Letter for whatever is sent to somebody with an address, and with Sheet for everything else. Both go on for as many pages as it takes.",
    "Use Heading, P, Points and Table for words. Set no font sizes of your own: there are 23 for a title, 14, 11.5 and 9.5 for headings, 9.5 for text and 8 for what is less important.",
    "There is one colour, the one of the company, from useColors. Use accent for words and color for areas. Status colours only for a status.",
    "Words go through the kit's t(de, en) unless somebody fills them in, so that every template speaks German and English.",
    "Rows of a table are never split, and headings never stand alone at the end of a page. Use together for whatever else belongs together.",
    "Leave out what is empty, with its heading.",
  ],
  fonts: {
    Inter: [
      { src: regular },
      { src: italic, style: "italic" },
      { src: medium, weight: 500 },
      { src: semibold, weight: 600 },
      { src: bold, weight: 700 },
    ],
  },
  components: {
    Brand: "The logo of the company, or its name.",
    Letter:
      "A page for an envelope with a window: address, facts, title, and all that has to be on it by law.",
    Sheet:
      "An ordinary page with kicker, title, lead and facts, portrait or landscape. `single` keeps it on one page.",
    Facts: "Labels and values in a line across the page.",
    Heading: "Three levels. Never alone at the end of a page.",
    P: "A paragraph with **bold**, *italic* and links. Empty lines make several.",
    Small: "Less important words, small and grey.",
    Points: "A list with bullets, numbers or boxes to tick.",
    Table:
      "Columns with a title, a width or a share, and an alignment. Its head is repeated on every page.",
    Items: "What is sold, as on invoices and proposals.",
    Sum: "One line of a sum, on the right side.",
    Sums: "Net, discount, each rate of tax and the total.",
    Prices: "All prices of a proposal, by how often they are charged.",
    Payment: "The own account, with a code for the apps of banks.",
    Note: "A box that stands out.",
    Quote: "What somebody said.",
    Columns: "Up to four next to each other, with shares if they differ.",
    Card: "A frame with a title. With a tone, it is a coloured area.",
    Stats: "Up to four large numbers.",
    Meter: "A bar for how far something is, from 0 to 1.",
    Status: "A small coloured word: good, busy, waiting, bad or idle.",
    Schedule: "Bars below months, for plans.",
    Blank: "Lines to write on by hand, or a value that is there already.",
    Signatures: "Where people sign.",
    Picture: "A picture with a line below it.",
    Divider: "A thin line.",
    RecordText: "A text from unite with all that can be in it.",
  },
  specimen: Specimen,
});
