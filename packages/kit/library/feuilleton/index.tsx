import {
  type Block,
  type BlockLooks,
  Blocks,
  Box,
  Circle,
  choice,
  defineDesignSystem,
  G,
  group,
  Image,
  Inline,
  image,
  type Language,
  line,
  linePath,
  list,
  mix,
  mm,
  number,
  Page,
  PageNumber,
  type PageSize,
  Path,
  Rect,
  Row,
  type Section,
  type Style,
  Svg,
  scaleOf,
  shorten,
  Text,
  text,
  useAsset,
  variants,
} from "@unite/kit";
import { Children, createContext, type ReactNode, useContext } from "react";
import { DISPLAY, LABEL, READ } from "./faces";
import serif from "./fonts/Fraunces-400Regular.ttf";
import serifItalic from "./fonts/Fraunces-400Regular_Italic.ttf";
import serifSemibold from "./fonts/Fraunces-600SemiBold.ttf";
import black from "./fonts/Fraunces-900Black.ttf";
import news from "./fonts/Newsreader-400Regular.ttf";
import newsItalic from "./fonts/Newsreader-400Regular_Italic.ttf";
import newsSemibold from "./fonts/Newsreader-600SemiBold.ttf";
import grotesk from "./fonts/SpaceGrotesk-500Medium.ttf";
import groteskBold from "./fonts/SpaceGrotesk-700Bold.ttf";

export * from "./faces";
export * from "./paper";

/* The look of a magazine: a heavy serif for what is loud, a quiet one for reading, and whole pages of colour. */

const tones = {
  paper: {
    ground: "#faf5ec",
    ink: "#1e1a16",
    accent: "#bf3524",
    soft: "#efe6d6",
    muted: "#6a6056",
  },
  white: {
    ground: "#ffffff",
    ink: "#1e1a16",
    accent: "#bf3524",
    soft: "#f4f0e9",
    muted: "#6a645c",
  },
  ink: { ground: "#1e1a16", ink: "#faf5ec", accent: "#f2a93b", soft: "#332c25", muted: "#b9aea0" },
  red: { ground: "#c03626", ink: "#fff8ee", accent: "#ffd58a", soft: "#a62c1e", muted: "#ffe3d6" },
  ochre: {
    ground: "#f2a93b",
    ink: "#1e1a16",
    accent: "#8a2013",
    soft: "#e59a27",
    muted: "#4d3a17",
  },
  blue: { ground: "#1f3f8f", ink: "#faf5ec", accent: "#f2a93b", soft: "#2b4d9f", muted: "#cdd6ee" },
  green: {
    ground: "#1f5a45",
    ink: "#faf5ec",
    accent: "#f2c14e",
    soft: "#2b6a54",
    muted: "#cfe3da",
  },
};
export type Tone = keyof typeof tones;
const toneNames = {
  paper: { en: "Paper", de: "Papier" },
  white: { en: "White", de: "Weiß" },
  ink: { en: "Black", de: "Schwarz" },
  red: { en: "Red", de: "Rot" },
  ochre: { en: "Ochre", de: "Ocker" },
  blue: { en: "Blue", de: "Blau" },
  green: { en: "Green", de: "Grün" },
};
/** Lets people choose the colour of a page. */
export const toneField = () => choice({ en: "Colour", de: "Farbe" }, toneNames);

const Toned = createContext<Tone>("paper");
/** The colours of the page this is on. */
export const useTone = () => ({ name: useContext(Toned), ...tones[useContext(Toned)] });
/** An area in another tone. All that is inside gets its colours. */
export function Area({
  tone,
  style,
  children,
  together,
}: {
  tone: Tone;
  style?: Style;
  children?: ReactNode;
  together?: boolean;
}) {
  return (
    <Toned.Provider value={tone}>
      <Box
        {...(together && { together })}
        style={{ backgroundColor: tones[tone].ground, color: tones[tone].ink, ...style }}
      >
        {children}
      </Box>
    </Toned.Provider>
  );
}

/** The logo, or the name if there is none. */
export function Brand({ size = 11, height = 22 }: { size?: number; height?: number }) {
  const { own } = useAsset();
  const { ink } = useTone();
  if (own.logo)
    return (
      <Image
        src={own.logo}
        style={{ height, maxWidth: 140, objectFit: "contain", objectPosition: "0% 50%" }}
      />
    );
  return (
    <Text
      style={{ fontFamily: LABEL, fontWeight: 700, fontSize: size, color: ink, lineHeight: 1.2 }}
    >
      {own.name}
    </Text>
  );
}

/* ------------------------------------------------------------- pages */

export interface CanvasProps {
  size?: PageSize;
  orientation?: "portrait" | "landscape";
  tone?: Tone;
  padding?: number;
  style?: Style;
  children?: ReactNode;
}
/** One page of any size on which everything has to fit: a poster, a card, a cover. */
export function Canvas({
  size = "A4",
  orientation,
  tone = "paper",
  padding = 40,
  style,
  children,
}: CanvasProps) {
  const { ground, ink } = tones[tone];
  return (
    <Toned.Provider value={tone}>
      <Page
        single
        size={size}
        {...(orientation && { orientation })}
        style={{
          fontFamily: READ,
          fontSize: 11,
          lineHeight: 1.4,
          color: ink,
          backgroundColor: ground,
          padding,
          ...style,
        }}
      >
        {children}
      </Page>
    </Toned.Provider>
  );
}

export interface PagesProps {
  tone?: Tone;
  /** At the top of every page, such as the title. */
  running?: string;
  orientation?: "portrait" | "landscape";
  children?: ReactNode;
}
/** Pages to read, as many as it takes, with the number of each at the lower end. */
export function Pages({
  tone = "paper",
  running = "",
  orientation = "portrait",
  children,
}: PagesProps) {
  const { ground, ink, muted } = tones[tone];
  const { own } = useAsset();
  const small: Style = { fontFamily: LABEL, fontSize: 7.5, color: muted, lineHeight: 1.28 };
  return (
    <Toned.Provider value={tone}>
      <Page
        orientation={orientation}
        style={{
          fontFamily: READ,
          fontSize: 11,
          lineHeight: 1.5,
          color: ink,
          backgroundColor: ground,
          paddingTop: mm(25),
          paddingBottom: mm(24),
          paddingHorizontal: mm(24),
        }}
      >
        <Row
          fixed
          style={{
            position: "absolute",
            top: mm(12),
            left: mm(24),
            right: mm(24),
            justifyContent: "space-between",
          }}
        >
          <Text style={small}>{own.name}</Text>
          <Text style={small}>{running}</Text>
        </Row>
        {children}
        <PageNumber
          style={{
            position: "absolute",
            bottom: mm(12),
            left: mm(24),
            right: mm(24),
            textAlign: "center",
            ...small,
          }}
        />
      </Page>
    </Toned.Provider>
  );
}

/* ------------------------------------------------------------- words */

/** Small words above a headline. */
export function Kicker({ children, style }: { children: string; style?: Style }) {
  const { accent } = useTone();
  if (!children) return null;
  return (
    <Text
      ahead={40}
      style={{
        fontFamily: LABEL,
        fontWeight: 700,
        fontSize: 9,
        color: accent,
        lineHeight: 1.3,
        marginBottom: 6,
        ...style,
      }}
    >
      {children}
    </Text>
  );
}
const sizes = { huge: 84, xl: 60, l: 42, m: 30, s: 21, xs: 15 };
export type HeadlineSize = keyof typeof sizes;
/** A size for so many letters: the more there are, the smaller they get, in steps and always the same for the same words. */
export const sizeFor = (words: string, largest: number, room: number) => {
  const length = Math.max(1, words.length);
  const steps = [1, 0.82, 0.68, 0.56, 0.46, 0.38];
  return Math.round(largest * (steps.find((step) => length * step * step <= room) ?? 0.38));
};
/** Loud words. A number as `size` is in points, see `sizeFor`. */
export function Headline({
  children,
  size = "l",
  light = false,
  style,
}: {
  children: string;
  size?: HeadlineSize | number;
  light?: boolean;
  style?: Style;
}) {
  const points = typeof size === "number" ? size : sizes[size];
  if (!children) return null;
  return (
    <Text
      ahead={50}
      style={{
        fontFamily: DISPLAY,
        fontWeight: light ? 400 : 900,
        fontSize: points,
        lineHeight: points > 34 ? 1.02 : 1.14,
        letterSpacing: points > 34 ? -0.018 * points : -0.1,
        ...style,
      }}
    >
      <Inline
        styles={{ bold: { fontWeight: 900 }, italic: { fontStyle: "italic", fontWeight: 400 } }}
      >
        {children}
      </Inline>
    </Text>
  );
}
/** The sentence below a headline. */
export function Lead({
  children,
  size = 15,
  style,
}: {
  children: string;
  size?: number;
  style?: Style;
}) {
  if (!children) return null;
  return (
    <Text
      style={{ fontFamily: DISPLAY, fontSize: size, lineHeight: 1.35, marginTop: 10, ...style }}
    >
      <Inline>{children}</Inline>
    </Text>
  );
}
/** Text to read. Empty lines make several paragraphs. */
export function Body({
  children,
  size = 11,
  style,
}: {
  children: string;
  size?: number;
  style?: Style;
}) {
  const parts = children.split(/\n\s*\n/).filter((part) => part.trim());
  return parts.map((part, index) => (
    <Text
      key={String(index)}
      orphans={2}
      widows={2}
      style={{
        fontFamily: READ,
        fontSize: size,
        lineHeight: 1.48,
        marginBottom: index < parts.length - 1 ? size * 0.7 : 0,
        ...style,
      }}
    >
      <Inline>{part.trim()}</Inline>
    </Text>
  ));
}
/** Small words in the label font. */
export function Caption({
  children,
  size = 8,
  style,
}: {
  children: string;
  size?: number;
  style?: Style;
}) {
  const { muted } = useTone();
  if (!children) return null;
  return (
    <Text style={{ fontFamily: LABEL, fontSize: size, lineHeight: 1.4, color: muted, ...style }}>
      <Inline>{children}</Inline>
    </Text>
  );
}
export function Rule({ thick = false, style }: { thick?: boolean; style?: Style }) {
  const { ink } = useTone();
  return <Box style={{ height: thick ? 3 : 0.8, backgroundColor: ink, ...style }} />;
}
/** Entries with a dash, or with large numbers. */
export function Points({
  items,
  size = 11,
  numbered = false,
  gap = 7,
}: {
  items: readonly string[];
  size?: number;
  numbered?: boolean;
  gap?: number;
}) {
  const { accent } = useTone();
  return (
    <Box style={{ gap }}>
      {items
        .filter((item) => item.trim())
        .map((item, index) => (
          <Row key={String(index)} style={{ gap: size * 0.7 }}>
            {numbered ? (
              <Text
                style={{
                  fontFamily: DISPLAY,
                  fontWeight: 900,
                  fontSize: size * 1.15,
                  lineHeight: 1.24,
                  marginTop: size * -0.16,
                  color: accent,
                  width: size * 1.5,
                  flexShrink: 0,
                }}
              >
                {index + 1}
              </Text>
            ) : (
              <Box
                style={{
                  width: size * 0.8,
                  height: Math.max(1.6, size * 0.14),
                  backgroundColor: accent,
                  marginTop: size * 0.66,
                  flexShrink: 0,
                }}
              />
            )}
            <Text style={{ flex: 1, fontSize: size, lineHeight: 1.42 }}>
              <Inline>{item}</Inline>
            </Text>
          </Row>
        ))}
    </Box>
  );
}
/** What somebody said, large. */
export function PullQuote({
  words,
  name = "",
  size = 22,
}: {
  words: string;
  name?: string;
  size?: number;
}) {
  const { accent } = useTone();
  if (!words) return null;
  return (
    <Box together style={{ marginVertical: 12 }}>
      <Text
        style={{
          fontFamily: DISPLAY,
          fontWeight: 900,
          fontSize: size * 2.6,
          lineHeight: 0.8,
          marginBottom: size * -0.6,
          color: accent,
        }}
      >
        “
      </Text>
      <Text style={{ fontFamily: DISPLAY, fontStyle: "italic", fontSize: size, lineHeight: 1.24 }}>
        <Inline styles={{ italic: { fontStyle: "normal" } }}>{words}</Inline>
      </Text>
      <Caption size={Math.max(8, size * 0.42)} style={{ marginTop: 6 }}>
        {name}
      </Caption>
    </Box>
  );
}
/** A label with a coloured ground. */
export function Tag({ children, tone = "ink" }: { children: string; tone?: Tone }) {
  if (!children) return null;
  return (
    <Row>
      <Box
        style={{ backgroundColor: tones[tone].ground, paddingHorizontal: 7, paddingVertical: 3 }}
      >
        <Text
          style={{
            fontFamily: LABEL,
            fontWeight: 700,
            fontSize: 8,
            lineHeight: 1.2,
            color: tones[tone].ink,
          }}
        >
          {children}
        </Text>
      </Box>
    </Row>
  );
}

/* ---------------------------------------------------------- pictures */

const seedOf = (words: string) =>
  [...words].reduce((sum, letter) => (sum * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003, 7);
/** Shapes that follow from the words, always the same for the same ones. For where a picture could be. */
export function Pattern({
  seed,
  columns = 6,
  rows = 4,
  style,
}: {
  seed: string;
  columns?: number;
  rows?: number;
  style?: Style;
}) {
  const { name, soft, accent, ink, ground } = useTone();
  const colors = [accent, ink, soft, mix(accent, ground, 0.45)];
  let state = seedOf(seed || "unite");
  const next = (count: number) => {
    state = (state * 1_103 + 12_345) % 1_000_003;
    return Math.floor((state / 1_000_003) * count);
  };
  const cells = Array.from({ length: columns * rows }, (_, index) => ({
    x: (index % columns) * 10,
    y: Math.floor(index / columns) * 10,
    shape: next(7),
    fill: colors[next(colors.length)] as string,
  }));
  return (
    <Box style={{ overflow: "hidden", backgroundColor: soft, ...style }}>
      <Svg
        cover
        viewBox={`0 0 ${columns * 10} ${rows * 10}`}
        style={{ width: "100%", height: "100%" }}
      >
        {cells.map(({ x, y, shape, fill }) => {
          const key = `${name}${x}-${y}`;
          if (shape === 0) return <Circle key={key} cx={x + 5} cy={y + 5} r={5} fill={fill} />;
          if (shape === 1)
            return <Path key={key} d={`M${x} ${y}h10a10 10 0 0 1 -10 10z`} fill={fill} />;
          if (shape === 2)
            return (
              <Path key={key} d={`M${x + 10} ${y + 10}h-10a10 10 0 0 1 10 -10z`} fill={fill} />
            );
          if (shape === 3) return <Rect key={key} x={x} y={y} width={10} height={5} fill={fill} />;
          if (shape === 4) return <Path key={key} d={`M${x} ${y + 10}l10 -10v10z`} fill={fill} />;
          if (shape === 5)
            return (
              <G key={key}>
                <Circle cx={x + 5} cy={y + 5} r={4.2} fill="none" stroke={fill} strokeWidth={1.4} />
              </G>
            );
          return null;
        })}
      </Svg>
    </Box>
  );
}
/** A picture that fills its place, or shapes if there is none. `seed` decides which. */
export function Photo({
  src,
  seed,
  style,
  caption = "",
  columns,
  rows,
}: {
  src: string;
  seed: string;
  style?: Style;
  caption?: string;
  columns?: number;
  rows?: number;
}) {
  return (
    <>
      {src ? (
        <Image src={src} style={{ objectFit: "cover", ...style }} />
      ) : (
        <Pattern
          seed={seed}
          {...(columns && { columns })}
          {...(rows && { rows })}
          {...(style && { style })}
        />
      )}
      <Caption style={{ marginTop: 5 }}>{caption}</Caption>
    </>
  );
}
/** The face of somebody, or their initials. */
export function Portrait({ src, name, size = 56 }: { src: string; name: string; size?: number }) {
  const { accent, ground } = useTone();
  if (src)
    return (
      <Image
        src={src}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          objectFit: "cover",
          flexShrink: 0,
        }}
      />
    );
  const initials = name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .slice(0, 2)
    .join("");
  return (
    <Box
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: accent,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text
        style={{
          fontFamily: DISPLAY,
          fontWeight: 900,
          fontSize: size * 0.36,
          lineHeight: 1.2,
          color: ground,
        }}
      >
        {initials}
      </Text>
    </Box>
  );
}

/* ----------------------------------------------------------- numbers */

export interface Figure {
  value: string;
  label: string;
}
/** How wide each letter of the heavy serif is, compared with its size. */
const letterWidths: [letters: string, width: number][] = [
  [" ", 0.21],
  [".,:;ijl", 0.36],
  ["-tfI1/", 0.52],
  ["rsz×ce7+–vaxyäJ", 0.61],
  ["3goö5$bqFSdkpZ269uüLhn8E4", 0.71],
];
const widthOf = (words: string) =>
  [...words].reduce(
    (sum, letter) =>
      sum +
      (letterWidths.find(([letters]) => letters.includes(letter))?.[1] ??
        (/[WMm]/.test(letter) ? 1.13 : 0.91)),
    0,
  );
/** The size for loud figures that have to fit into a line of so many points. */
export const figureFor = (words: string, largest: number, width: number) =>
  Math.min(largest, width / Math.max(widthOf(words), 0.5));
const GAP = 18;
/** Large numbers next to each other, as large as `size` or as the widest one has room for. */
export function Numbers({
  items,
  size = 40,
  perRow = 3,
  width = 459,
}: {
  items: readonly Figure[];
  size?: number;
  perRow?: number;
  /** How much room there is for a whole row, in points. */
  width?: number;
}) {
  const { accent, ink } = useTone();
  // All of them alike.
  const room = (width - GAP * (perRow - 1)) / perRow;
  const figures = Math.min(...items.map(({ value }) => figureFor(value, size, room)));
  const lines: Figure[][] = [];
  for (let at = 0; at < items.length; at += perRow) lines.push(items.slice(at, at + perRow));
  return (
    <Box style={{ gap: size * 0.45 }}>
      {lines.map((line, index) => (
        <Row key={String(index)} together style={{ gap: GAP }}>
          {Array.from({ length: perRow }, (_, at) => line[at]).map((item, at) => (
            <Box
              key={String(at)}
              style={{
                flex: 1,
                ...(item && { borderTopWidth: 2, borderColor: ink, paddingTop: 7 }),
              }}
            >
              {item && (
                <Text
                  style={{
                    fontFamily: DISPLAY,
                    fontWeight: 900,
                    fontSize: figures,
                    lineHeight: 1.05,
                    letterSpacing: -0.02 * figures,
                    color: accent,
                  }}
                >
                  {item.value}
                </Text>
              )}
              {item && (
                <Text
                  style={{
                    fontFamily: LABEL,
                    fontSize: Math.max(8.5, size * 0.24),
                    lineHeight: 1.35,
                    marginTop: 4,
                  }}
                >
                  {item.label}
                </Text>
              )}
            </Box>
          ))}
        </Row>
      ))}
    </Box>
  );
}
export interface Bar {
  label: string;
  value: number;
}
/** Bars from the left, each with its number at the end. */
export function Bars({
  items,
  unit = "",
  size = 10,
}: {
  items: readonly Bar[];
  unit?: string;
  size?: number;
}) {
  const { accent, soft } = useTone();
  const { number: write } = useAsset();
  const most = Math.max(...items.map(({ value }) => Math.abs(value)), 0) || 1;
  const ends = items.map(({ value }) => [write(value), unit].filter(Boolean).join("\u00a0"));
  // As wide as the longest number.
  const end = Math.max(5, ...ends.map((words) => words.length * 0.66)) * size;
  return (
    <Box style={{ gap: size * 0.75 }}>
      {items.map(({ label, value }, index) => (
        <Row key={String(index)} together style={{ alignItems: "center", gap: 10 }}>
          <Text
            style={{
              width: "32%",
              flexShrink: 0,
              fontFamily: LABEL,
              fontSize: size,
              lineHeight: 1.25,
            }}
          >
            {label}
          </Text>
          <Box style={{ flex: 1, height: size * 1.5, backgroundColor: soft }}>
            <Box
              style={{
                height: size * 1.5,
                width: `${Math.round((Math.abs(value) / most) * 1000) / 10}%`,
                backgroundColor: accent,
              }}
            />
          </Box>
          <Text
            style={{
              width: end,
              flexShrink: 0,
              textAlign: "right",
              fontFamily: LABEL,
              fontWeight: 700,
              fontSize: size,
              lineHeight: 1.25,
            }}
          >
            {ends[index]}
          </Text>
        </Row>
      ))}
    </Box>
  );
}
/** How something went over time. */
export function Curve({
  items,
  unit = "",
  width,
  height,
  size = 9,
}: {
  items: readonly Bar[] /** Above the numbers on the left. */;
  unit?: string;
  width: number;
  height: number;
  size?: number;
}) {
  const { accent, soft, muted, ground } = useTone();
  const { number: write } = useAsset();
  if (!items.length) return null;
  const { max, ticks } = scaleOf(items.map(({ value }) => value));
  const side =
    Math.max(
      ...ticks.map((tick) => `${write(tick)}${tick === max && unit ? `  ${unit}` : ""}`.length),
    ) *
      size *
      0.66 +
    12;
  const [w, h] = [width - side, height - size * 2.4];
  const {
    line: curve,
    area,
    points,
  } = linePath(
    items.map(({ value }) => Math.max(0, value)),
    w - size * 2,
    h,
    max,
    0,
  );
  const every = Math.ceil(items.length / Math.max(2, Math.floor(w / (size * 5.5))));
  return (
    <Box style={{ width, height }}>
      {ticks.map((tick) => (
        <Text
          key={tick}
          style={{
            position: "absolute",
            left: 0,
            width: side - 8,
            top: h - (tick / max) * h - size * 0.5 + 4,
            textAlign: "right",
            fontFamily: LABEL,
            fontSize: size,
            lineHeight: 1.2,
            color: muted,
          }}
        >
          {[write(tick), tick === max && unit].filter(Boolean).join("\u00a0")}
        </Text>
      ))}
      <Svg
        viewBox={`${-size} -4 ${w} ${h + 8}`}
        style={{ position: "absolute", left: side, top: 0, width: w, height: h + 8 }}
      >
        {ticks.map((tick) => (
          <Rect
            key={tick}
            x={-size}
            y={h - (tick / max) * h - 0.4}
            width={w}
            height={0.8}
            fill={soft}
          />
        ))}
        <Path d={area} fill={mix(accent, ground, 0.8)} />
        <Path d={curve} stroke={accent} strokeWidth={2.4} fill="none" strokeLinejoin="round" />
        {points.map(({ x, y }) => (
          <Circle key={x} cx={x} cy={y} r={3.2} fill={accent} />
        ))}
      </Svg>
      {items.map(
        ({ label }, index) =>
          index % every === 0 && (
            <Text
              key={String(index)}
              style={{
                position: "absolute",
                top: h + size * 1.1,
                left: side + (points[index]?.x ?? 0) + size - size * 3,
                width: size * 6,
                textAlign: "center",
                fontFamily: LABEL,
                fontSize: size,
                lineHeight: 1.2,
                color: muted,
              }}
            >
              {label}
            </Text>
          ),
      )}
    </Box>
  );
}

/** Next to each other, of the same width or by `shares`. */
export function Columns({
  children,
  gap = 20,
  shares,
  style,
}: {
  children: ReactNode;
  gap?: number;
  shares?: number[];
  style?: Style;
}) {
  return (
    <Row style={{ gap, ...style }}>
      {Children.toArray(children).map((child, index) => (
        <Box key={String(index)} style={{ flex: shares?.[index] ?? 1 }}>
          {child}
        </Box>
      ))}
    </Row>
  );
}
/** A table with a thick line below its head, which is repeated on every page. */
export function Table({
  head,
  rows,
  size = 10,
}: {
  head: readonly string[];
  rows: readonly (readonly string[])[];
  size?: number;
}) {
  const { ink, soft } = useTone();
  const cell = (content: string, index: number, style: Style) => (
    <Text
      key={String(index)}
      style={{
        flex: index ? 1 : 1.5,
        fontSize: size,
        lineHeight: 1.35,
        ...(index && { textAlign: "right" }),
        ...style,
      }}
    >
      <Inline>{content}</Inline>
    </Text>
  );
  return (
    <>
      {/* The titles never stand alone at the end of a page. */}
      <Box ahead={60} />
      <Box>
        <Row
          fixed
          style={{ gap: 12, paddingBottom: size * 0.5, borderBottomWidth: 2, borderColor: ink }}
        >
          {head.map((title, index) =>
            cell(title, index, { fontFamily: LABEL, fontWeight: 700, fontSize: size * 0.88 }),
          )}
        </Row>
        {rows.map((row, at) => (
          <Row
            key={String(at)}
            together
            style={{
              gap: 12,
              paddingVertical: size * 0.55,
              borderBottomWidth: 0.8,
              borderColor: mix(soft, ink, 0.12),
            }}
          >
            {head.map((_, index) =>
              cell(
                row[index] ?? "",
                index,
                index ? { fontFamily: LABEL, fontSize: size * 0.94 } : {},
              ),
            )}
          </Row>
        ))}
      </Box>
    </>
  );
}

/* ------------------------------------------------------------ slides */

const titled = { title: line({ en: "Title", de: "Titel" }, { max: 70 }) };
const kicker = line({ en: "Above the title", de: "Über dem Titel" }, { max: 50 });
const point = (max: number) => text({ en: "Entry", de: "Punkt" }, { max });
/** The twelve layouts of a slide. Every deck of this design system has the same ones. */
export const slides = () =>
  list(
    { en: "Slides", de: "Folien" },
    variants(
      { en: "Slide", de: "Folie" },
      {
        cover: {
          label: { en: "Cover", de: "Titelseite" },
          fields: {
            kicker,
            title: line({ en: "Title", de: "Titel" }, { max: 80 }),
            lead: text({ en: "Below it", de: "Darunter" }, { max: 160 }),
            picture: image({ en: "Picture", de: "Bild" }),
            tone: toneField(),
          },
        },
        chapter: {
          label: { en: "Chapter", de: "Kapitel" },
          fields: {
            number: line({ en: "Number", de: "Nummer" }, { max: 4 }),
            ...titled,
            tone: toneField(),
          },
        },
        statement: {
          label: { en: "One sentence", de: "Ein Satz" },
          fields: {
            kicker,
            words: text({ en: "Sentence", de: "Satz" }, { max: 170 }),
            tone: toneField(),
          },
        },
        text: {
          label: { en: "Text", de: "Text" },
          fields: { kicker, ...titled, text: text({ en: "Text", de: "Text" }, { max: 900 }) },
        },
        points: {
          label: { en: "Points", de: "Punkte" },
          fields: {
            kicker,
            ...titled,
            points: list({ en: "Points", de: "Punkte" }, point(170), { max: 6 }),
            numbered: choice(
              { en: "In front", de: "Davor" },
              {
                dash: { en: "A dash", de: "Ein Strich" },
                number: { en: "A number", de: "Eine Zahl" },
              },
            ),
          },
        },
        columns: {
          label: { en: "Columns", de: "Spalten" },
          fields: {
            kicker,
            ...titled,
            columns: list(
              { en: "Columns", de: "Spalten" },
              group(
                { en: "Column", de: "Spalte" },
                {
                  title: line({ en: "Title", de: "Titel" }, { max: 40 }),
                  text: text({ en: "Text", de: "Text" }, { max: 260 }),
                },
              ),
              { min: 1, max: 4 },
            ),
          },
        },
        picture: {
          label: { en: "Text and picture", de: "Text und Bild" },
          fields: {
            kicker,
            ...titled,
            text: text({ en: "Text", de: "Text" }, { max: 480 }),
            picture: image({ en: "Picture", de: "Bild" }),
            side: choice(
              { en: "Picture", de: "Bild" },
              {
                right: { en: "On the right", de: "Rechts" },
                left: { en: "On the left", de: "Links" },
              },
            ),
          },
        },
        full: {
          label: { en: "Large picture", de: "Großes Bild" },
          fields: {
            picture: image({ en: "Picture", de: "Bild" }),
            title: line({ en: "On it", de: "Darauf" }, { max: 70 }),
            tone: toneField(),
          },
        },
        numbers: {
          label: { en: "Numbers", de: "Zahlen" },
          fields: {
            kicker,
            ...titled,
            numbers: list(
              { en: "Numbers", de: "Zahlen" },
              group(
                { en: "Number", de: "Zahl" },
                {
                  value: line({ en: "Number", de: "Zahl" }, { max: 10 }),
                  label: line({ en: "What it is", de: "Was sie sagt" }, { max: 70 }),
                },
              ),
              { min: 1, max: 6 },
            ),
            source: line({ en: "Source", de: "Quelle" }, { max: 120 }),
          },
        },
        chart: {
          label: { en: "Chart", de: "Diagramm" },
          fields: {
            kicker,
            ...titled,
            kind: choice(
              { en: "As", de: "Als" },
              {
                bars: { en: "Bars", de: "Balken" },
                curve: { en: "A line over time", de: "Linie über die Zeit" },
              },
            ),
            unit: line({ en: "Unit", de: "Einheit" }, { max: 6 }),
            values: list(
              { en: "Values", de: "Werte" },
              group(
                { en: "Value", de: "Wert" },
                {
                  label: line({ en: "Name", de: "Name" }, { max: 28 }),
                  value: number({ en: "Value", de: "Wert" }, { min: 0 }),
                },
              ),
              { min: 1, max: 12 },
            ),
            source: line({ en: "Source", de: "Quelle" }, { max: 120 }),
          },
        },
        quote: {
          label: { en: "Quote", de: "Zitat" },
          fields: {
            words: text({ en: "Words", de: "Worte" }, { max: 260 }),
            name: line({ en: "Who", de: "Wer" }, { max: 80 }),
            picture: image({ en: "Face", de: "Gesicht" }),
            tone: toneField(),
          },
        },
        people: {
          label: { en: "People", de: "Menschen" },
          fields: {
            kicker,
            ...titled,
            people: list(
              { en: "People", de: "Menschen" },
              group(
                { en: "Person", de: "Person" },
                {
                  name: line({ en: "Name", de: "Name" }, { max: 32 }),
                  role: line({ en: "Role", de: "Rolle" }, { max: 40 }),
                  picture: image({ en: "Face", de: "Gesicht" }),
                },
              ),
              { min: 1, max: 8 },
            ),
          },
        },
      },
    ),
    { min: 1, max: 60 },
  );
type SlideOf<V> = V extends { _zod: { output: infer O } } ? O : never;
export type Slide = SlideOf<ReturnType<typeof slides>>[number];

function Frame({
  tone = "paper",
  kicker: above = "",
  title = "",
  children,
}: {
  tone?: Tone;
  kicker?: string;
  title?: string;
  children?: ReactNode;
}) {
  const { muted } = tones[tone];
  return (
    <Canvas
      size="SLIDE"
      tone={tone}
      style={{ padding: 0, paddingHorizontal: 64, paddingTop: 52, paddingBottom: 56, fontSize: 18 }}
    >
      {(above || title) && (
        <Box style={{ marginBottom: 38, maxWidth: 780 }}>
          <Kicker style={{ fontSize: 13 }}>{above}</Kicker>
          <Headline size={title.length > 50 ? 32 : 40}>{title}</Headline>
        </Box>
      )}
      {children}
      <Row style={{ position: "absolute", left: 64, right: 110, bottom: 24 }}>
        <Brand size={10} height={16} />
      </Row>
      <PageNumber
        style={{
          position: "absolute",
          right: 64,
          bottom: 24,
          fontFamily: LABEL,
          fontSize: 10,
          color: muted,
        }}
      />
    </Canvas>
  );
}
const fill: Style = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 };

/** One slide of `slides()`. */
export function SlidePage({ slide }: { slide: Slide }) {
  switch (slide.layout) {
    case "cover":
      return (
        <Canvas size="SLIDE" tone={slide.tone} padding={0}>
          <Photo
            src={slide.picture}
            seed={slide.title}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 370 }}
            columns={5}
            rows={7}
          />
          <Box style={{ width: 590, height: 540, padding: 56, justifyContent: "space-between" }}>
            <Brand size={14} height={26} />
            <Box>
              <Kicker style={{ fontSize: 14 }}>{slide.kicker}</Kicker>
              <Headline size={sizeFor(slide.title, 72, 22)}>{slide.title}</Headline>
              <Lead size={20} style={{ marginTop: 16 }}>
                {slide.lead}
              </Lead>
            </Box>
          </Box>
        </Canvas>
      );
    case "chapter":
      return (
        <Frame tone={slide.tone}>
          <ChapterNumber>{slide.number}</ChapterNumber>
          <Headline size={sizeFor(slide.title, 76, 40)} style={{ maxWidth: 780 }}>
            {slide.title}
          </Headline>
        </Frame>
      );
    case "statement":
      return (
        <Frame tone={slide.tone}>
          <Box style={{ height: 420, justifyContent: "center", maxWidth: 800 }}>
            <Kicker style={{ fontSize: 14, marginBottom: 14 }}>{slide.kicker}</Kicker>
            <Headline size={sizeFor(slide.words, 62, 60)}>{slide.words}</Headline>
          </Box>
        </Frame>
      );
    case "text":
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          <Box style={{ maxWidth: 700 }}>
            <Body size={slide.text.length > 620 ? 16 : slide.text.length > 320 ? 20 : 25}>
              {slide.text}
            </Body>
          </Box>
        </Frame>
      );
    case "points":
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          <Box style={{ maxWidth: 780 }}>
            <Points
              items={slide.points}
              numbered={slide.numbered === "number"}
              size={sizeOf(slide.points.join("").length, slide.points.length)}
              gap={slide.points.length > 4 ? 11 : 18}
            />
          </Box>
        </Frame>
      );
    case "columns":
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          <Columns gap={24}>
            {slide.columns.map((column, index) => (
              <Box key={String(index)}>
                <Rule thick style={{ marginBottom: 12 }} />
                <Headline
                  size={
                    slide.columns.length > 3 || slide.columns.some((each) => each.title.length > 24)
                      ? 19
                      : 29
                  }
                  style={{ marginBottom: 10 }}
                >
                  {column.title}
                </Headline>
                <Body
                  size={
                    slide.columns.length > 3 || slide.columns.some((each) => each.text.length > 170)
                      ? slide.columns.length > 3 &&
                        slide.columns.some((each) => each.text.length > 170)
                        ? 13.5
                        : 15
                      : 21
                  }
                >
                  {column.text}
                </Body>
              </Box>
            ))}
          </Columns>
        </Frame>
      );
    case "picture": {
      const isLeft = slide.side === "left";
      return (
        <Canvas size="SLIDE" padding={0}>
          <Photo
            src={slide.picture}
            seed={slide.title + slide.text}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              width: 420,
              ...(isLeft ? { left: 0 } : { right: 0 }),
            }}
            columns={5}
            rows={6}
          />
          <Box
            style={{
              marginLeft: isLeft ? 420 : 0,
              width: 540,
              height: 540,
              padding: 56,
              justifyContent: "center",
            }}
          >
            <Kicker style={{ fontSize: 13 }}>{slide.kicker}</Kicker>
            <Headline size={sizeFor(slide.title, 40, 34)} style={{ marginBottom: 16 }}>
              {slide.title}
            </Headline>
            <Body size={slide.text.length > 300 ? 15 : 18}>{slide.text}</Body>
          </Box>
        </Canvas>
      );
    }
    case "full":
      return (
        <Canvas size="SLIDE" tone={slide.tone} padding={0}>
          <Photo src={slide.picture} seed={slide.title} style={fill} columns={12} rows={7} />
          {slide.title && (
            <Area
              tone={slide.tone}
              style={{
                position: "absolute",
                left: 0,
                bottom: 48,
                maxWidth: 760,
                paddingVertical: 20,
                paddingLeft: 64,
                paddingRight: 32,
              }}
            >
              <Headline size={sizeFor(slide.title, 40, 40)}>{slide.title}</Headline>
            </Area>
          )}
        </Canvas>
      );
    case "numbers":
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          <Numbers
            items={slide.numbers}
            size={slide.numbers.length > 3 ? 52 : 92}
            width={832}
            perRow={slide.numbers.length === 4 ? 2 : Math.min(3, slide.numbers.length)}
          />
          <Caption size={10} style={{ marginTop: 18 }}>
            {slide.source}
          </Caption>
        </Frame>
      );
    case "chart":
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          {slide.kind === "bars" ? (
            <Bars
              items={slide.values}
              unit={slide.unit}
              size={
                slide.values.length > 8
                  ? slide.title.length > 50
                    ? 9.5
                    : 11
                  : slide.values.length > 5
                    ? 15
                    : 21
              }
            />
          ) : (
            <Curve
              items={slide.values}
              unit={slide.unit}
              width={832}
              height={slide.title.length > 50 ? 250 : 300}
              size={13}
            />
          )}
          <Caption size={10} style={{ marginTop: 14 }}>
            {slide.source}
          </Caption>
        </Frame>
      );
    case "quote":
      return (
        <Frame tone={slide.tone}>
          <Row style={{ height: 430, alignItems: "center", gap: 44 }}>
            {slide.picture && <Portrait src={slide.picture} name={slide.name} size={190} />}
            <Box style={{ flex: 1, maxWidth: 780 }}>
              <PullQuote
                words={slide.words}
                name={slide.name}
                size={slide.words.length > 150 ? 28 : 38}
              />
            </Box>
          </Row>
        </Frame>
      );
    case "people": {
      const perRow = Math.min(4, slide.people.length);
      const size = slide.people.length > 4 ? 52 : 150;
      return (
        <Frame kicker={slide.kicker} title={slide.title}>
          <Row style={{ flexWrap: "wrap", rowGap: 14 }}>
            {slide.people.map(({ name, role, picture }, index) => (
              <Box key={String(index)} style={{ width: `${100 / perRow}%`, paddingRight: 16 }}>
                <Portrait src={picture} name={name} size={size} />
                <Text
                  style={{
                    fontFamily: DISPLAY,
                    fontWeight: 600,
                    fontSize: slide.people.length > 4 ? 15 : 22,
                    lineHeight: 1.2,
                    marginTop: 7,
                  }}
                >
                  {name}
                </Text>
                <Caption size={slide.people.length > 4 ? 10 : 14}>{role}</Caption>
              </Box>
            ))}
          </Row>
        </Frame>
      );
    }
  }
}
/** Few points are large, many are small. */
const sizeOf = (letters: number, count: number) =>
  letters < 160 && count < 5
    ? 28
    : letters < 320
      ? 23
      : letters < 520
        ? 19
        : letters < 760
          ? 16
          : 14;
const ChapterNumber = ({ children }: { children: string }) => {
  const { accent } = useTone();
  return (
    <Text
      style={{
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: 150,
        lineHeight: 1,
        color: accent,
        marginTop: 40,
        marginBottom: 14,
      }}
    >
      {children}
    </Text>
  );
};
/** A whole deck. */
export const Deck = ({ slides: all }: { slides: readonly Slide[] }) =>
  all.map((slide, index) => <SlidePage key={String(index)} slide={slide} />);

/** Slides from the sections of a text: a cover, and for each heading what fits it best. Nothing is made up. */
export function slidesFrom(
  title: string,
  sections: readonly Section[],
  language: Language,
): Slide[] {
  const made: Slide[] = [
    {
      layout: "cover",
      kicker: "",
      title: shorten(title, 80),
      lead: shorten(sections[0]?.title ? "" : (sections[0]?.paragraphs[0] ?? ""), 160),
      picture: "",
      tone: "red",
    },
  ];
  const [before] = sections;
  if (before && !before.title && before.paragraphs.length > 1)
    made.push({
      layout: "text",
      kicker: "",
      title: "",
      text: shorten(before.paragraphs.slice(1).join("\n\n"), 900),
    });
  for (const section of sections) {
    const heading = shorten(section.title, 70);
    const { points, picture, paragraphs, quotes } = section;
    if (!section.title) continue;
    if (picture)
      made.push({
        layout: "picture",
        kicker: "",
        title: heading,
        text: shorten(paragraphs.join(" "), 480),
        picture,
        side: made.length % 2 ? "right" : "left",
      });
    else if (paragraphs.length)
      made.push({
        layout: "text",
        kicker: "",
        title: heading,
        text: shorten(paragraphs.join("\n\n"), 900),
      });
    // Long lists take several slides, and what is written above one has its own.
    for (let at = 0; at < points.length && at < 24; at += 6)
      made.push({
        layout: "points",
        kicker: "",
        title: heading,
        points: points.slice(at, at + 6).map((entry) => shorten(entry, 170)),
        numbered: "dash",
      });
    if (!picture && !paragraphs.length && !points.length && !quotes.length)
      made.push({
        layout: "chapter",
        number: String(made.filter(({ layout }) => layout === "chapter").length + 1),
        title: heading,
        tone: "blue",
      });
    for (const words of quotes)
      made.push({
        layout: "quote",
        words: shorten(words, 260),
        name: "",
        picture: "",
        tone: "ochre",
      });
  }
  made.push({
    layout: "statement",
    kicker: "",
    words: language === "de" ? "Danke." : "Thank you.",
    tone: "ink",
  });
  return made.slice(0, 60);
}

/* ---------------------------------------------------- texts of unite */

const looks: BlockLooks = {
  paragraph: (words) => (
    <Text orphans={2} widows={2} style={{ marginBottom: 8 }}>
      {words}
    </Text>
  ),
  heading: (words, level) => (
    <Text
      ahead={60}
      style={{
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: [24, 17, 13][level - 1] as number,
        lineHeight: 1.15,
        marginTop: [20, 14, 10][level - 1] as number,
        marginBottom: 6,
      }}
    >
      {words}
    </Text>
  ),
  item: (mark, words, inside) => <Listed mark={mark} words={words} inside={inside} />,
  quote: (words, inside) => <Quoted words={words} inside={inside} />,
  callout: (icon, words, inside) => (
    <Area tone="ochre" style={{ padding: 14, marginVertical: 8 }}>
      <Row style={{ gap: 10 }}>
        {icon && <Text>{icon}</Text>}
        <Box style={{ flex: 1 }}>
          <Text>{words}</Text>
          {inside}
        </Box>
      </Row>
    </Area>
  ),
  table: (rows, headRows) => <Plain rows={rows} headRows={headRows} />,
  code: (words) => (
    <Text style={{ fontFamily: LABEL, fontSize: 9, marginVertical: 8 }}>{words}</Text>
  ),
  divider: () => <Rule style={{ marginVertical: 14 }} />,
  picture: (src, caption) => (
    <Box together style={{ marginVertical: 10 }}>
      <Image src={src} style={{ maxHeight: 320, objectFit: "contain", objectPosition: "0% 0%" }} />
      <Caption style={{ marginTop: 5 }}>{caption}</Caption>
    </Box>
  ),
};
function Listed({
  mark,
  words,
  inside,
}: {
  mark: { kind: string; number: number; checked: boolean };
  words: ReactNode;
  inside: ReactNode;
}) {
  const { accent } = useTone();
  const sign = mark.kind === "number" ? `${mark.number}` : "";
  return (
    <Row style={{ gap: 9, marginBottom: 5 }}>
      <Box style={{ width: 13, flexShrink: 0 }}>
        {sign ? (
          <Text style={{ fontFamily: DISPLAY, fontWeight: 900, color: accent }}>{sign}</Text>
        ) : mark.kind === "check" ? (
          <Svg viewBox="0 0 20 20" width={10} height={10} style={{ marginTop: 3 }}>
            <Circle cx={10} cy={10} r={8.5} fill="none" stroke={accent} strokeWidth={2.4} />
            {mark.checked && <Circle cx={10} cy={10} r={4.6} fill={accent} />}
          </Svg>
        ) : (
          <Box style={{ width: 9, height: 1.8, backgroundColor: accent, marginTop: 7.5 }} />
        )}
      </Box>
      <Box style={{ flex: 1 }}>
        <Text>{words}</Text>
        {inside && <Box style={{ marginTop: 5 }}>{inside}</Box>}
      </Box>
    </Row>
  );
}
function Quoted({ words, inside }: { words: ReactNode; inside: ReactNode }) {
  const { accent } = useTone();
  return (
    <Box
      together
      style={{ marginVertical: 14, borderLeftWidth: 3, borderColor: accent, paddingLeft: 14 }}
    >
      <Text style={{ fontFamily: DISPLAY, fontStyle: "italic", fontSize: 17, lineHeight: 1.28 }}>
        {words}
      </Text>
      {inside}
    </Box>
  );
}
function Plain({ rows, headRows }: { rows: ReactNode[][]; headRows: number }) {
  const { ink, soft } = useTone();
  return (
    <Box style={{ marginVertical: 10, borderTopWidth: 2, borderColor: ink }}>
      {rows.map((row, index) => (
        <Row
          key={String(index)}
          together
          style={{
            gap: 10,
            paddingVertical: 5,
            borderBottomWidth: index < headRows ? 1 : 0.8,
            borderColor: index < headRows ? ink : mix(soft, ink, 0.12),
          }}
        >
          {row.map((cell, at) => (
            <Text
              key={String(at)}
              style={{
                flex: 1,
                fontSize: row.length > 5 ? 8 : 10,
                ...(index < headRows && { fontFamily: LABEL, fontWeight: 700 }),
              }}
            >
              {cell}
            </Text>
          ))}
        </Row>
      ))}
    </Box>
  );
}
/** A text from unite, such as `record.text`, set as an article. */
export const RecordText = ({ blocks }: { blocks: readonly Block[] }) => (
  <Blocks blocks={blocks} looks={looks} styles={{ bold: { fontWeight: 600 } }} />
);

function Specimen() {
  const { t } = useAsset();
  return (
    <>
      <Canvas tone="red" padding={48}>
        <Brand size={14} />
        <Pattern
          seed="Feuilleton"
          columns={8}
          rows={6}
          style={{ height: 370, marginVertical: 34 }}
        />
        <Kicker>{t("Ein Design System", "A design system")}</Kicker>
        <Headline size="huge">Feuille&shy;ton</Headline>
        <Lead>
          {t(
            "Laut, wenn es laut sein soll. Und ruhig, wo jemand liest.",
            "Loud where it should be loud. And quiet where somebody reads.",
          )}
        </Lead>
      </Canvas>
      <Pages running="Feuilleton">
        <Kicker>{t("Zum Lesen", "To read")}</Kicker>
        <Headline size="l">
          {t("Drei Schriften, sieben Farben", "Three fonts, seven colours")}
        </Headline>
        <Lead>
          {t(
            "Fraunces ruft, Newsreader erzählt, Space Grotesk beschriftet.",
            "Fraunces calls, Newsreader tells, Space Grotesk labels.",
          )}
        </Lead>
        <Rule thick style={{ marginVertical: 16 }} />
        <Columns>
          <Body>
            {t(
              "Ein Text mit **betonten** und *schrägen* Worten. Er steht in einer Schrift, die für Zeitungen gemacht ist, und bleibt auch klein gut lesbar.",
              "A text with **strong** and *slanted* words. It is set in a font made for newspapers, and stays readable when it is small.",
            )}
          </Body>
          <Points
            items={[
              t("Ein Punkt", "A point"),
              t("Noch einer", "Another one"),
              t("Und der letzte", "And the last"),
            ]}
            numbered
          />
        </Columns>
        <PullQuote words={t("Es sieht nach uns aus.", "It looks like us.")} name="Mira Sommer" />
        <Numbers
          items={[
            { value: "24", label: t("Gespräche", "Conversations") },
            { value: "71 %", label: t("kommen in den Laden", "come to the shop") },
            { value: "3×", label: t("so oft wieder", "as often again") },
          ]}
        />
        <Box style={{ marginTop: 20 }}>
          <Bars
            items={[
              { label: t("Laden", "Shop"), value: 71 },
              { label: "Website", value: 20 },
              { label: t("Telefon", "Phone"), value: 9 },
            ]}
            unit="%"
          />
        </Box>
        <Row style={{ marginTop: 22 }}>
          {(Object.keys(tones) as Tone[]).map((tone) => (
            <Area key={tone} tone={tone} style={{ flex: 1, height: 44, padding: 6 }}>
              <Text style={{ fontFamily: LABEL, fontSize: 8 }}>{tone}</Text>
            </Area>
          ))}
        </Row>
      </Pages>
      <SlidePage
        slide={{
          layout: "numbers",
          kicker: t("Folien", "Slides"),
          title: t("Zwölf Layouts für jedes Deck", "Twelve layouts for every deck"),
          numbers: [
            { value: "12", label: "Layouts" },
            { value: "16:9", label: "Format" },
            { value: "7", label: t("Farben", "Colours") },
          ],
          source: "",
        }}
      />
    </>
  );
}

export default defineDesignSystem({
  name: "Feuilleton",
  description:
    "The look of a magazine: a heavy serif, whole pages of colour, large numbers and pictures. For slides, posters, cards and things to read.",
  rules: [
    "Three fonts with one job each: Fraunces (DISPLAY) for headlines and quotes, Newsreader (READ) for reading, Space Grotesk (LABEL) for labels and numbers in charts.",
    "Seven tones: paper, white, ink, red, ochre, blue and green. A page has one, chosen with tone, and everything on it takes its colours from useTone. Never set a colour of your own.",
    "Use Canvas for one page of any size, Pages for something to read, and slides with Deck for slides. Do not build slides by hand.",
    "One loud thing per page: a headline, a number or a picture. Everything else stays small.",
    "Headlines get their size from sizeFor, so that long ones still fit, and large figures from figureFor. Text that people read is at least 10 points, on slides 14.",
    "Where a picture can be, use Photo with a seed: without a picture it draws shapes, so that nothing looks unfinished.",
  ],
  fonts: {
    Newsreader: [
      { src: news },
      { src: newsItalic, style: "italic" },
      { src: newsSemibold, weight: 600 },
    ],
    Fraunces: [
      { src: serif },
      { src: serifItalic, style: "italic" },
      { src: serifSemibold, weight: 600 },
      { src: black, weight: 900 },
    ],
    "Space Grotesk": [
      { src: grotesk, weight: 500 },
      { src: groteskBold, weight: 700 },
    ],
  },
  components: {
    Canvas: "One page of any size and tone. Everything has to fit on it.",
    Pages: "Pages to read in a tone, as many as it takes, with running head and page numbers.",
    Area: "An area in another tone. All that is inside takes its colours.",
    Brand: "The logo of the company, or its name.",
    Kicker: "Small coloured words above a headline.",
    Headline: "Loud words: huge, xl, l, m, s, xs or a size in points.",
    Lead: "The sentence below a headline.",
    Body: "Text to read, with **bold**, *italic* and links. Empty lines make paragraphs.",
    Caption: "Small words in the label font.",
    Rule: "A line across, thin or thick.",
    Points: "Entries with a dash or a large number.",
    PullQuote: "What somebody said, large, with their name.",
    Tag: "A small label on a coloured ground.",
    Pattern: "Shapes that follow from words. Fills the place its style gives it.",
    Photo: "A picture that fills its place, or a Pattern if there is none.",
    Portrait: "A round face, or initials.",
    Numbers: "Large numbers with what they say, in rows.",
    Bars: "A chart with bars from the left.",
    Curve: "A line over time. Needs width and height in points.",
    Columns: "Next to each other, with shares if they differ.",
    Table:
      "A table with a thick line below its head. The first column is for words, the others are on the right.",
    SlidePage: "One slide of the field slides().",
    Deck: "All slides of the field slides().",
    RecordText: "A text from unite, set as an article.",
    Paper:
      "The pages of an invoice or a proposal: address, facts, and who it is from at the lower end.",
    Items: "What is sold, from an invoice or a proposal.",
    Sums: "What it adds up to, with discount and tax.",
    Sum: "One more line below it. The last one is loud.",
    Prices: "All prices of a proposal, what comes again and again apart.",
    Payment: "The account to pay to, with a code for the apps of banks.",
    Signatures: "A line for each person to sign on.",
  },
  specimen: Specimen,
});
