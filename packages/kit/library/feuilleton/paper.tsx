import {
  Box,
  type Buyer,
  type InvoiceContent,
  type Item,
  mix,
  mm,
  Page,
  PageNumber,
  type ProposalContent,
  QrCode,
  Row,
  type Style,
  type Sums as SumsOf,
  Text,
  useAsset,
} from "@unite/kit";
import type { ReactNode } from "react";
import { DISPLAY, LABEL, READ } from "./faces";
import { Area, Body, Brand, Caption, Headline, Rule, useTone } from "./index";

/* What is sold: the pages of invoices and proposals, with all that the law wants on them. */

const LEFT = mm(24);
const RIGHT = mm(18);
/** The titles of a table, one row and what it adds up to, which stay together. */
const ONE_ROW = 210;

const label: Style = { fontFamily: LABEL, fontWeight: 500, fontSize: 8, lineHeight: 1.35 };
const bold: Style = { fontFamily: LABEL, fontWeight: 700 };

export type Fact = [label: string, value: string | false | null | undefined];

export interface PaperProps {
  title: string;
  subtitle?: string;
  /** Stands in the window of an envelope. */
  to?: Pick<Buyer, "name" | "person" | "address"> | null;
  facts?: Fact[];
  /** At the top right, such as that it is a draft. */
  mark?: string;
  children?: ReactNode;
}
/** A letter with a loud title, its facts in a band of colour, and at the lower end who it is from. */
export function Paper({ title, subtitle = "", to, facts = [], mark = "", children }: PaperProps) {
  const { own } = useAsset();
  const { ink, muted, accent } = useTone();
  const shown = facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <Page
      style={{
        fontFamily: READ,
        fontSize: 10.5,
        lineHeight: 1.45,
        color: ink,
        backgroundColor: "#ffffff",
        paddingTop: mm(20),
        paddingLeft: LEFT,
        paddingRight: RIGHT,
        paddingBottom: mm(33),
      }}
    >
      <Row
        style={{
          position: "absolute",
          top: mm(14),
          left: LEFT,
          right: RIGHT,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brand size={13} height={28} />
        <Text style={{ ...bold, fontSize: 12, color: accent }}>{mark}</Text>
      </Row>
      <Box style={{ marginTop: mm(22), minHeight: mm(30), width: mm(84) }}>
        <Text style={{ ...label, fontSize: 6.8, color: muted, marginBottom: mm(4) }}>
          {[own.name, ...own.address].filter(Boolean).join(" · ")}
        </Text>
        {to && <Address to={to} />}
      </Box>
      <Headline size={title.length > 26 ? 22 : 28}>{title}</Headline>
      {subtitle && (
        <Text style={{ fontFamily: DISPLAY, fontSize: 12.5, lineHeight: 1.3, marginTop: 3 }}>
          {subtitle}
        </Text>
      )}
      {shown.length > 0 && <Facts facts={shown} />}
      <Box style={{ marginTop: 11 }}>{children}</Box>
      <Legal />
    </Page>
  );
}

function Address({ to }: { to: Pick<Buyer, "name" | "person" | "address"> }) {
  const { t } = useAsset();
  return (
    <Box>
      <Text style={{ fontWeight: 600 }}>{to.name}</Text>
      {to.person && to.person !== to.name && <Text>{`${t("z. H.", "Attn.")} ${to.person}`}</Text>}
      {to.address.map((line, index) => (
        <Text key={String(index)}>{line}</Text>
      ))}
    </Box>
  );
}

/** A band of colour with three facts next to each other. */
function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <Area tone="ochre" together style={{ marginTop: 9, paddingHorizontal: 14, paddingTop: 8 }}>
      <Row style={{ flexWrap: "wrap", columnGap: 12 }}>
        {facts.map(([name, value]) => (
          <Box key={name} style={{ width: "31%", paddingBottom: 6 }}>
            <Caption size={7.6}>{name}</Caption>
            <Text style={{ ...bold, fontSize: 9.5, lineHeight: 1.35 }}>{value}</Text>
          </Box>
        ))}
      </Row>
    </Area>
  );
}

/** Who it is from, on every page, with the number of the page. */
function Legal() {
  const { own, t } = useAsset();
  const { ink, muted } = useTone();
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
    <>
      <Box
        fixed
        style={{
          position: "absolute",
          left: LEFT,
          right: RIGHT,
          bottom: mm(9),
          height: mm(22),
          borderTopWidth: 2,
          borderColor: ink,
          paddingTop: mm(3),
        }}
      >
        <Row style={{ gap: 14 }}>
          {columns.map((lines, index) => (
            <Box key={String(index)} style={{ flex: 1 }}>
              {lines.map((line) => (
                <Text key={line} style={{ ...label, fontSize: 7, color: muted }}>
                  {line}
                </Text>
              ))}
            </Box>
          ))}
        </Row>
      </Box>
      <PageNumber
        unlessSingle
        format={t("Seite {page} von {pages}", "Page {page} of {pages}")}
        style={{
          position: "absolute",
          bottom: mm(5),
          right: RIGHT,
          ...label,
          fontSize: 7,
          color: muted,
        }}
      />
    </>
  );
}

/** One line of a sum, on the right side of the page. The last one is loud. */
export function Sum({
  label: name,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  const { muted } = useTone();
  if (isLast)
    return (
      <Area
        tone="ink"
        together
        style={{ marginLeft: "40%", marginTop: 6, paddingHorizontal: 12, paddingVertical: 6 }}
      >
        <Row style={{ justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <Text style={{ ...bold, fontSize: 9.5, flexShrink: 1 }}>{name}</Text>
          <Text style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 17, flexShrink: 0 }}>
            {value}
          </Text>
        </Row>
      </Area>
    );
  return (
    <Row
      together
      style={{
        marginLeft: "40%",
        paddingHorizontal: 12,
        paddingVertical: 1.5,
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <Text style={{ ...label, fontSize: 9, color: muted, flexShrink: 1 }}>{name}</Text>
      <Text style={{ ...label, fontSize: 9.5, flexShrink: 0 }}>{value}</Text>
    </Row>
  );
}

/** What it adds up to, with the discount and each rate of tax. */
export function Sums({
  sums: { discount, discountPercent, net, taxes, gross },
  hasTax,
  currency,
  isLast = true,
}: {
  sums: SumsOf;
  hasTax: boolean;
  currency: string;
  /** The last line is what has to be paid. */
  isLast?: boolean;
}) {
  const { t, money, percent } = useAsset();
  return (
    <Box together style={{ marginTop: 6 }}>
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
      <Sum label={t("Gesamtbetrag", "Total")} value={money(gross, currency)} isLast={isLast} />
    </Box>
  );
}

/** What is sold. Its titles are on every page it goes on to, and no row is ever split. */
export function Items({
  items,
  hasTax,
  currency,
  sums,
}: {
  items: readonly Item[];
  hasTax: boolean;
  currency: string;
  /** What it adds up to. It never stands alone on a page. */
  sums?: ReactNode;
}) {
  const { t, money, number, percent } = useAsset();
  const { ink, soft, muted } = useTone();
  const widths = [64, 74, ...(hasTax ? [34] : []), 78];
  const amounts = (values: readonly string[], style: Style) =>
    values.map((value, index) => (
      <Text
        key={String(index)}
        style={{
          ...label,
          fontSize: 9,
          width: widths[index] ?? 0,
          flexShrink: 0,
          textAlign: "right",
          ...style,
        }}
      >
        {value}
      </Text>
    ));
  return (
    <>
      {/* The titles never stand alone at the end of a page. */}
      <Box ahead={sums && items.length === 1 ? ONE_ROW : 60} />
      <Box style={{ marginTop: 6 }}>
        <Row fixed style={{ gap: 8, paddingBottom: 5, borderBottomWidth: 2, borderColor: ink }}>
          <Text style={{ ...label, ...bold, flex: 1 }}>{t("Leistung", "Service")}</Text>
          {amounts(
            [
              t("Menge", "Quantity"),
              t("Einzelpreis", "Unit price"),
              ...(hasTax ? [t("USt", "VAT")] : []),
              t("Betrag", "Amount"),
            ],
            { ...bold, fontSize: 8 },
          )}
        </Row>
        {items.map((item, index) => (
          <Box key={String(index)} together>
            <Row
              style={{
                gap: 8,
                paddingVertical: 4,
                borderBottomWidth: 0.8,
                borderColor: mix(soft, ink, 0.12),
              }}
            >
              <Box style={{ flex: 1 }}>
                <Text style={{ fontWeight: 600, fontSize: 11, lineHeight: 1.35 }}>
                  {item.title}
                </Text>
                {item.description.trim() && (
                  <Text style={{ fontSize: 9.5, lineHeight: 1.4, color: muted }}>
                    {item.description.trim()}
                  </Text>
                )}
                {item.maxQuantity ? (
                  <Text style={{ fontSize: 9.5, color: muted }}>
                    {`${t("höchstens", "at most")} ${[number(item.maxQuantity), item.unit].filter(Boolean).join(" ")}`}
                  </Text>
                ) : null}
              </Box>
              {amounts(
                [
                  [number(item.quantity), item.unit].filter(Boolean).join(" "),
                  money(item.unitPrice, currency),
                  ...(hasTax ? [percent(item.taxRate)] : []),
                  money(item.net, currency),
                ],
                { paddingTop: 2 },
              )}
            </Row>
            {index === items.length - 1 && sums}
          </Box>
        ))}
      </Box>
    </>
  );
}

/** All prices of a proposal: what is charged once, and apart from it what comes again and again. */
export function Prices({ proposal }: { proposal: ProposalContent }) {
  const { t } = useAsset();
  const { groups, hasTax, currency, taxNote } = proposal;
  const names = {
    once: t("Einmalig", "Once"),
    monthly: t("Monatlich", "Every month"),
    quarterly: t("Vierteljährlich", "Every quarter"),
    yearly: t("Jährlich", "Every year"),
  };
  const isPlain = groups.every(({ rhythm }) => rhythm === "once");
  return (
    <Box>
      {groups.map((group) => (
        <Box key={group.rhythm} style={{ marginBottom: 14 }}>
          {!isPlain && (
            <Box ahead={group.items.length > 1 ? 100 : ONE_ROW}>
              <Headline size="xs">{names[group.rhythm]}</Headline>
            </Box>
          )}
          <Items
            items={group.items}
            hasTax={hasTax}
            currency={currency}
            sums={<Sums sums={group} hasTax={hasTax} currency={currency} />}
          />
        </Box>
      ))}
      {taxNote && <Body size={9.5}>{`${taxNote}.`}</Body>}
    </Box>
  );
}

/** The account to pay to, with a code for the apps of banks. */
export function Payment({
  invoice,
  children = "",
}: {
  invoice: Pick<InvoiceContent, "paymentCode" | "number">;
  /** What to do, above the account. */
  children?: string;
}) {
  const { own, t } = useAsset();
  const { muted } = useTone();
  if (!own.iban) return null;
  const rows = [
    ["IBAN", own.iban.replace(/(.{4})(?=.)/g, "$1 ")],
    ["BIC", own.bic],
    [t("Verwendungszweck", "Payment reference"), invoice.number],
  ].filter(([, value]) => value);
  return (
    <Box together style={{ marginTop: 11 }}>
      <Rule />
      <Row style={{ justifyContent: "space-between", gap: 20, marginTop: 8 }}>
        <Box style={{ gap: 3, flex: 1 }}>
          {children && <Text style={{ marginBottom: 5 }}>{children}</Text>}
          {rows.map(([name, value]) => (
            <Row key={name} style={{ gap: 8 }}>
              <Text style={{ ...label, fontSize: 9, width: 92, flexShrink: 0, color: muted }}>
                {name}
              </Text>
              <Text style={{ ...bold, fontSize: 9, flex: 1 }}>{value}</Text>
            </Row>
          ))}
        </Box>
        {invoice.paymentCode && (
          <Box style={{ alignItems: "center", gap: 4, width: 110 }}>
            <QrCode value={invoice.paymentCode} size={60} />
            <Text style={{ ...label, fontSize: 6.6, color: muted, textAlign: "center" }}>
              {t("Mit der App Ihrer Bank scannen", "Scan with the app of your bank")}
            </Text>
          </Box>
        )}
      </Row>
    </Box>
  );
}

/** A line for each person to sign on. */
export function Signatures({ people }: { people: readonly { name: string; role?: string }[] }) {
  const { t } = useAsset();
  const { ink } = useTone();
  return (
    <Row
      together
      style={{ flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, marginTop: 14 }}
    >
      {people.map(({ name, role = "" }, index) => (
        <Box key={String(index)} style={{ width: "47%" }}>
          <Box style={{ height: 44, borderBottomWidth: 2, borderColor: ink }} />
          <Caption size={7.5} style={{ marginTop: 4 }}>
            {t("Ort, Datum, Unterschrift", "Place, date, signature")}
          </Caption>
          <Text style={{ fontWeight: 600 }}>{name}</Text>
          {role && <Text style={{ fontSize: 9.5 }}>{role}</Text>}
        </Box>
      ))}
    </Row>
  );
}
