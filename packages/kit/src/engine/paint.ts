import { readFileSync } from "node:fs";
import layoutDocument from "@react-pdf/layout";
import renderDocument from "@react-pdf/render";
import * as fontkit from "fontkit";
import german from "hyphen/de/index.js";
import english from "hyphen/en-gb/index.js";
import PDFDocument from "pdfkit";
import type { FontFace } from "../define.js";
import type { Described, Problem } from "../sandbox.js";
import { TemplateError } from "./machine.js";

/*
 * Makes a PDF of the tree that comes out of the machine. Nothing in it is believed: only elements and styles that are listed
 * here get through, each with a value of the right form. A picture is one that the caller has handed over, never an address.
 */

const MAX_NODES = 60_000;
const MAX_DEPTH = 80;
const MAX_LETTERS = 2_000_000;
const MAX_PAGES = 400;
/** In letters: what is longer is drawn in parts. Some two pages. */
const LONG = 6_000;
const PART = 2_000;

export interface Look {
  /** The fonts of the design system, by name. The first one is used where none is named. */
  fonts: Record<string, FontFace[]>;
  /** All pictures and fonts, by the name the tree uses for them. */
  assets: ReadonlyMap<string, Uint8Array>;
}
export interface Paper {
  title: string;
  author: string;
  language: "de" | "en";
  /** The day it says it was made on, because the same config gives the same file. */
  date: string;
}
export interface Painted {
  pdf: Buffer;
  pages: number;
  /** What does not fit, with the field it comes from. The PDF shows it, but should not go to anybody. */
  problems: Problem[];
  /** Letters that no font has, and that are a question mark now. */
  missing: string;
  /** All that can be read on the pages. */
  words: string;
}

type Style = Record<string, unknown>;
interface Node {
  type: string;
  box: { top?: number; left?: number; width?: number; height?: number };
  style: Style;
  props: Record<string, unknown>;
  children: (Node | Words)[];
  lines?: {
    box: { width: number; height: number; x: number; y: number };
    string: string;
    runs: { start?: number; positions?: { xAdvance: number }[] }[];
  }[];
}
interface Words {
  type: "TEXT_INSTANCE";
  value: string;
}

/* ---------------------------------------------------------------- styles */

const UNITS: Record<string, number> = { "": 1, pt: 1, mm: 72 / 25.4, cm: 72 / 2.54, in: 72 };
const MOST = 20_000;
type Check = (value: unknown) => unknown;

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= MOST;
const number: Check = (value) => (isNumber(value) ? value : undefined);
const positive: Check = (value) => (isNumber(value) && value >= 0 ? value : undefined);
const share: Check = (value) => (isNumber(value) ? Math.min(1, Math.max(0, value)) : undefined);
const length: Check = (value) => {
  if (isNumber(value) || value === "auto") return value;
  const found =
    typeof value === "string" ? /^(-?\d{1,5}(?:\.\d{1,20})?)(%|mm|cm|pt|in)?$/.exec(value) : null;
  if (!found) return undefined;
  const [, amount, unit = ""] = found;
  return unit === "%"
    ? `${Math.round(Number(amount) * 10_000) / 10_000}%`
    : Number(amount) * (UNITS[unit] ?? 1);
};
const oneOf =
  (...allowed: string[]): Check =>
  (value) =>
    allowed.includes(value as string) ? value : undefined;
const COLOR =
  /^(#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d{1,6})\s*)?\)|white|black|transparent)$/i;
const color: Check = (value) =>
  typeof value === "string" && COLOR.test(value) ? value : undefined;
const form =
  (pattern: RegExp, max: number): Check =>
  (value) =>
    typeof value === "string" && value.length <= max && pattern.test(value) ? value : undefined;
const transform = form(
  /^((rotate|translate|translateX|translateY|scale|scaleX|scaleY|skew|skewX|skewY|matrix)\([-\d.,\s a-z%]{1,100}\)\s*)+$/,
  300,
);

const CHECKS: Record<string, Check> = {
  display: oneOf("flex"),
  position: oneOf("relative", "absolute"),
  zIndex: number,
  overflow: oneOf("hidden"),
  aspectRatio: positive,
  flex: positive,
  flexGrow: positive,
  flexShrink: positive,
  flexDirection: oneOf("row", "row-reverse", "column", "column-reverse"),
  flexWrap: oneOf("wrap", "nowrap"),
  alignItems: oneOf("flex-start", "flex-end", "center", "stretch", "baseline"),
  alignSelf: oneOf("auto", "flex-start", "flex-end", "center", "stretch", "baseline"),
  alignContent: oneOf(
    "flex-start",
    "flex-end",
    "center",
    "stretch",
    "space-between",
    "space-around",
  ),
  justifyContent: oneOf(
    "flex-start",
    "flex-end",
    "center",
    "space-between",
    "space-around",
    "space-evenly",
  ),
  backgroundColor: color,
  color,
  opacity: share,
  borderStyle: oneOf("solid", "dashed", "dotted"),
  fontSize: (value) => (isNumber(value) && value >= 1 && value <= 1_000 ? value : undefined),
  fontStyle: oneOf("normal", "italic"),
  fontWeight: (value) => (isNumber(value) && value >= 1 && value <= 1_000 ? value : undefined),
  letterSpacing: number,
  lineHeight: (value) => (isNumber(value) && value >= 0.5 && value <= 10 ? value : undefined),
  textAlign: oneOf("left", "right", "center", "justify"),
  textDecoration: oneOf("none", "underline", "line-through"),
  textDecorationColor: color,
  textIndent: number,
  textTransform: oneOf("none", "uppercase", "lowercase", "capitalize"),
  objectFit: oneOf("contain", "cover", "fill", "none", "scale-down"),
  objectPosition: form(/^[-\d.% a-z]+$/, 40),
  transform,
  transformOrigin: form(/^[-\d.% a-z]+$/, 40),
};
for (const name of [
  "top",
  "right",
  "bottom",
  "left",
  "width",
  "minWidth",
  "maxWidth",
  "height",
  "minHeight",
  "maxHeight",
  "flexBasis",
  "gap",
  "rowGap",
  "columnGap",
])
  CHECKS[name] = length;
for (const side of ["", "Top", "Right", "Bottom", "Left", "Horizontal", "Vertical"]) {
  CHECKS[`margin${side}`] = length;
  CHECKS[`padding${side}`] = length;
}
for (const side of ["", "Top", "Right", "Bottom", "Left"]) {
  CHECKS[`border${side}Width`] = positive;
  CHECKS[`border${side}Color`] = color;
}
for (const corner of ["", "TopLeft", "TopRight", "BottomLeft", "BottomRight"])
  CHECKS[`border${corner}Radius`] = positive;

const DRAWN: Record<string, string> = {
  svg: "SVG",
  g: "G",
  path: "PATH",
  rect: "RECT",
  circle: "CIRCLE",
  ellipse: "ELLIPSE",
  line: "LINE",
  polygon: "POLYGON",
  polyline: "POLYLINE",
};
const NUMBERS = "x y width height rx ry cx cy r x1 y1 x2 y2 strokeWidth".split(" ");
const DRAWN_CHECKS: Record<string, Check> = {
  ...Object.fromEntries(NUMBERS.map((name) => [name, number])),
  fill: (value) => (value === "none" ? value : color(value)),
  stroke: (value) => (value === "none" ? value : color(value)),
  opacity: share,
  fillOpacity: share,
  strokeOpacity: share,
  strokeLinecap: oneOf("butt", "round", "square"),
  strokeLinejoin: oneOf("miter", "round", "bevel"),
  strokeDasharray: form(/^[\d.,\s]+$/, 100),
  transform,
  d: form(/^[-+\d.,\seMmLlHhVvCcSsQqTtAaZz]*$/, 400_000),
  points: form(/^[-+\d.,\se]*$/, 200_000),
};

const HREF = /^(https:\/\/|mailto:|tel:)[^\s"<>\\^`{|}]+$/;
const SIZES: Record<string, [number, number]> = {
  A3: [841.89, 1190.55],
  A4: [595.28, 841.89],
  A5: [419.53, 595.28],
  A6: [297.64, 419.53],
  LETTER: [612, 792],
  SLIDE: [960, 540],
};

/* ----------------------------------------------------------------- fonts */

type Font = fontkit.Font;
interface Face {
  weight: number;
  style: string;
  font: Font;
}
/** Has the signs that few fonts have, such as arrows, ticks and faces, so that no text has holes. */
const SIGNS = "signs";
let signs: Font | undefined;

class Fonts {
  private readonly families = new Map<string, Face[]>();
  readonly first: string;
  readonly unknown = new Set<string>();
  private readonly known = new Map<string, boolean>();

  constructor({ fonts, assets }: Look) {
    for (const [name, faces] of Object.entries(fonts)) {
      if (!Array.isArray(faces) || !faces.length)
        throw new TemplateError(`The font ${name} has no files`);
      this.families.set(
        name,
        faces.map(({ src, weight = 400, style = "normal" }) => {
          const bytes = assets.get(src);
          if (!bytes)
            throw new TemplateError(
              `There is no file for the font ${name}: import it, and use what you have imported as src`,
            );
          return { weight, style, font: open(bytes, name) };
        }),
      );
    }
    this.first = [...this.families.keys()][0] ?? "";
    signs ??= open(
      readFileSync(new URL("../../fonts/NotoEmoji-400Regular.ttf", import.meta.url)),
      SIGNS,
    );
    this.families.set(SIGNS, [{ weight: 400, style: "normal", font: signs }]);
  }

  has(name: string) {
    return this.families.has(name) && name !== SIGNS;
  }
  names() {
    return [...this.families.keys()].filter((name) => name !== SIGNS);
  }

  /** The nearest there is, as in a browser: the right style first, then the right weight. */
  private pick(name: string, weight: number, style: string): Font {
    const faces = this.families.get(name) ?? this.families.get(SIGNS) ?? [];
    const right = faces.filter((face) => face.style === style);
    const [best] = (right.length ? right : faces).toSorted(
      (a, b) =>
        Math.abs(a.weight - weight) - Math.abs(b.weight - weight) ||
        (weight > 500 ? b.weight - a.weight : a.weight - b.weight),
    );
    return (best as Face).font;
  }

  /** Whatever nothing can draw becomes a question mark, as an empty box would say even less. */
  clean(words: string, family: string) {
    let result = "";
    for (const letter of words.normalize("NFC")) {
      const code = letter.codePointAt(0) ?? 0;
      if (letter === "\t") result += " ";
      // Marks that only change how the sign before them looks, or that nobody sees.
      else if (letter === "\r" || (code < 32 && letter !== "\n") || (code >= 0x7f && code < 0xa0))
        continue;
      else if (
        [0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2060, 0xfeff, 0xfe0e, 0xfe0f].includes(code)
      )
        continue;
      else if (code >= 0x1f3fb && code <= 0x1f3ff) continue;
      else if (code >= 0xe0000 && code <= 0xe0fff) continue;
      else if (letter === "\n" || letter === "\u00ad" || letter === "\u2028")
        result += letter === "\u2028" ? "\n" : letter;
      else if (this.knows(family, letter, code)) result += letter;
      else if (code === 0x202f || code === 0x2009) result += "\u00a0";
      else if (code === 0x2011) result += "-";
      else if (code === 0x2212) result += "-";
      else {
        this.unknown.add(letter);
        result += "?";
      }
    }
    return result;
  }
  private knows(family: string, letter: string, code: number) {
    const key = `${family}/${letter}`;
    let known = this.known.get(key);
    if (known === undefined) {
      known = [family, SIGNS].some((name) =>
        this.pick(name, 400, "normal").hasGlyphForCodePoint(code),
      );
      this.known.set(key, known);
    }
    return known;
  }

  /** What the library that sets the pages asks for. It never gets to load anything by itself. */
  readonly store = {
    getFont: ({
      fontFamily,
      fontWeight,
      fontStyle,
    }: {
      fontFamily: string;
      fontWeight?: number;
      fontStyle?: string;
    }) => ({
      data: this.pick(fontFamily, Number(fontWeight ?? 400), fontStyle ?? "normal"),
    }),
    load: async () => {},
    getEmojiSource: () => null,
    getHyphenationCallback: () => null,
  };
}

function open(bytes: Uint8Array, name: string): Font {
  try {
    const font = fontkit.create(Buffer.from(bytes));
    if ("fonts" in font || !("glyphForCodePoint" in font)) throw new Error();
    // Reads what is needed later, so that a broken file is noticed here.
    font.layout("Aa1");
    return font as Font;
  } catch {
    throw new TemplateError(`The font ${name} cannot be read`);
  }
}

/* ------------------------------------------------------------ hyphenation */

const SOFT = "\u00ad";
type Parts = (string | { string: string; hyphen: null })[];
/** Cuts words only where people would, and long addresses at their dots and lines. */
function hyphenate(language: "de" | "en", isSmall: boolean) {
  const known = new Map<string, Parts>();
  const cut = (word: string): Parts => {
    if (word.includes(SOFT)) return word.split(SOFT);
    if (word.length > 16 && /[/@._?&=]/.test(word) && !/^\d[\d.,]*$/.test(word))
      return word
        .split(/(?<=[/@._?&=-])/)
        .flatMap((part) => part.match(/.{1,24}/gu) ?? [])
        .map((string) => ({ string, hyphen: null }));
    // What is large breaks between words. Only what is too long for that is cut.
    if (word.length < (isSmall ? 10 : 13)) return [word];
    // No word of any language. Looking for syllables in it would take minutes.
    if (word.length > 80) return word.match(/.{1,12}/gu) ?? [];
    if (!/\p{L}/u.test(word))
      return word.length > 40
        ? (word.match(/.{1,20}/gu) ?? []).map((string) => ({ string, hyphen: null }))
        : [word];
    const parts = (language === "de" ? german : english)
      .hyphenateSync(word, { minWordLength: 8 })
      .split(SOFT);
    const [first = "", last = ""] = [parts[0], parts.at(-1)];
    if (parts.length > 1 && first.length < 3) parts.splice(0, 2, first + parts[1]);
    if (parts.length > 1 && last.length < 3) parts.splice(-2, 2, (parts.at(-2) as string) + last);
    return parts.flatMap((part) => (part.length > 40 ? (part.match(/.{1,20}/gu) ?? []) : [part]));
  };
  return (word: string) => {
    const parts = known.get(word) ?? cut(word);
    known.set(word, parts);
    // The library changes what it gets.
    return parts.map((part) => (typeof part === "string" ? part : { ...part }));
  };
}

/* ------------------------------------------------------------ from the tree */

interface Mark {
  /** The words, as they came out of the template. */
  words: string;
  maxLines?: number;
}

class Builder {
  readonly marks: Mark[] = [];
  /** For each page of the template: whether it may go on on another. */
  readonly single: boolean[] = [];
  readonly problems: Problem[] = [];
  private nodes = 0;
  private flows = 0;
  private letters = 0;
  private readonly small;
  private readonly large;

  constructor(
    private readonly fonts: Fonts,
    private readonly assets: ReadonlyMap<string, Uint8Array>,
    language: "de" | "en",
    /** What may be split over pages although it should not be, by its number. */
    private readonly loose: ReadonlySet<number>,
  ) {
    this.small = hyphenate(language, true);
    this.large = hyphenate(language, false);
  }

  private count(depth: number) {
    this.nodes += 1;
    if (this.nodes > MAX_NODES) throw new TemplateError("There is too much on these pages");
    if (depth > MAX_DEPTH) throw new TemplateError("Too much is inside of each other");
  }

  document(tree: unknown): Node {
    if (!Array.isArray(tree)) throw new TemplateError("Nothing came out of it");
    const pages = tree.map((element) => this.page(element as Described));
    if (!pages.length)
      throw new TemplateError("There is no page. A template returns one or more <Page>");
    if (pages.length > MAX_PAGES) throw new TemplateError(`There are more than ${MAX_PAGES} pages`);
    return { type: "DOCUMENT", box: {}, style: {}, props: {}, children: pages };
  }

  private style(given: unknown, element: string): Style {
    const style: Style = {};
    for (const each of Array.isArray(given) ? given.flat(5) : [given]) {
      if (!each || typeof each !== "object") continue;
      for (const [name, value] of Object.entries(each)) {
        if (value === undefined || value === null || name === "maxLines") continue;
        if (name === "fontFamily") {
          if (typeof value !== "string" || !this.fonts.has(value))
            throw new TemplateError(
              `There is no font "${String(value).slice(0, 80)}". There are: ${this.fonts.names().join(", ")}`,
            );
          style.fontFamily = [value, SIGNS];
          continue;
        }
        if (name === "display" && value === "none") {
          style.display = "none";
          continue;
        }
        const check = Object.hasOwn(CHECKS, name) ? CHECKS[name] : undefined;
        if (!check)
          throw new TemplateError(
            `<${element}> has a style that does not exist here: ${name.slice(0, 80)}`,
          );
        const checked = check(value);
        if (checked === undefined)
          throw new TemplateError(
            `<${element}> cannot have ${name}: ${JSON.stringify(value)?.slice(0, 80)}`,
          );
        style[name] = checked;
      }
    }
    return style;
  }

  private page(element: Described): Node {
    this.count(0);
    if (typeof element === "string" || element?.type !== "page")
      throw new TemplateError("Everything has to be inside of a <Page>");
    const { props, children } = element;
    const style = this.style(props.style, "Page");
    const size = this.size(props.size, props.orientation);
    const inherited = {
      family: this.fonts.first,
      size: Number(style.fontSize ?? 10),
      line: Number(style.lineHeight ?? 1.4),
      isRow: style.flexDirection === "row",
    };
    if (Array.isArray(style.fontFamily)) inherited.family = style.fontFamily[0];
    this.single.push(props.single === true);
    return {
      type: "PAGE",
      box: {},
      style: {
        fontFamily: [this.fonts.first, SIGNS],
        fontSize: 10,
        lineHeight: 1.4,
        color: "#000000",
        ...style,
      },
      // Whatever has to stay on one page may go on as well, so that people see how much too long it is.
      props: { size, page: this.single.length - 1 },
      children: this.children(children, inherited, 1).map((child) =>
        // Its place is counted from the edges of the page, so it never goes on to another one.
        props.single === true && child.style.position === "absolute"
          ? { ...child, props: { ...child.props, fixed: true } }
          : child,
      ),
    };
  }

  private size(size: unknown, orientation: unknown): [number, number] {
    let found = SIZES[typeof size === "string" ? size : "A4"];
    if (size && typeof size === "object") {
      const { width, height } = size as { width: unknown; height: unknown };
      const isFine = (value: unknown): value is number =>
        isNumber(value) && value >= 20 && value <= 2_000;
      if (!isFine(width) || !isFine(height))
        throw new TemplateError("A page is between 20 and 2000 mm wide and high");
      found = [(width * 72) / 25.4, (height * 72) / 25.4];
    }
    if (!found)
      throw new TemplateError(`There is no size "${String(size).slice(0, 40)}" for a page`);
    const [a, b] = found;
    if (orientation === "landscape") return [Math.max(a, b), Math.min(a, b)];
    if (orientation === "portrait") return [Math.min(a, b), Math.max(a, b)];
    return found;
  }

  private children(children: unknown, inherited: Inherited, depth: number): Node[] {
    if (!Array.isArray(children)) return [];
    return children.flatMap((child: Described) => {
      const words = wordsIn(child);
      if (words !== undefined) {
        if (!words.trim()) return [];
        throw new TemplateError(`Words have to be inside of a <Text>: "${words.slice(0, 80)}"`);
      }
      const node = this.element(child as Exclude<Described, string>, inherited, depth);
      return node ? [node] : [];
    });
  }

  private flow(props: Record<string, unknown>): { wrap?: boolean; flow: number } {
    const flow = this.flows++;
    return {
      flow,
      ...(props.fixed === true && { fixed: true }),
      ...(props.break === true && { break: true }),
      ...(props.together === true && !this.loose.has(flow) && { wrap: false }),
      ...(isNumber(props.ahead) && { minPresenceAhead: props.ahead }),
      ...(isNumber(props.orphans) && { orphans: props.orphans }),
      ...(isNumber(props.widows) && { widows: props.widows }),
    };
  }

  private element(
    element: Exclude<Described, string>,
    inherited: Inherited,
    depth: number,
  ): Node | null {
    this.count(depth);
    const { type, props, children } = element;
    if (!props || typeof props !== "object")
      throw new TemplateError("Something came out of it that is not an element");
    switch (type) {
      case "box": {
        const style = this.style(props.style, "Box");
        if (style.display === "none") return null;
        const inside = {
          ...inherited,
          isRow: String(style.flexDirection ?? "column").startsWith("row"),
        };
        if (Array.isArray(style.fontFamily)) inside.family = style.fontFamily[0];
        if (style.fontSize) inside.size = Number(style.fontSize);
        if (style.lineHeight) inside.line = Number(style.lineHeight);
        const flow = this.flow(props);
        const before = this.letters;
        const all = this.children(children, inside, depth + 1);
        // So much never fits on one page, see `tallerThanPage`. This way it need not be tried.
        if (this.letters - before > LONG) flow.wrap = true;
        return {
          type: "VIEW",
          box: {},
          style: this.shrink(style, inherited),
          props: flow,
          children: movable(all, style),
        };
      }
      case "text":
      case "link":
      case "pagenumber":
        return this.text(element, inherited, depth);
      case "image": {
        const { src } = props;
        const style = this.style(props.style, "Image");
        if (style.display === "none") return null;
        const bytes = typeof src === "string" ? this.assets.get(src) : undefined;
        if (!bytes) {
          if (typeof src === "string" && /^[0-9a-f-]{36}$/.test(src)) {
            this.problems.push({
              path: [src],
              message: "This picture is not there any more, or is not a picture",
              code: "no_picture",
            });
            return null;
          }
          throw new TemplateError(
            "An Image needs an imported file or the value of an image field as src",
          );
        }
        return {
          type: "IMAGE",
          box: {},
          style: this.shrink(style, inherited),
          props: { src: bytes, cache: false },
          children: [],
        };
      }
      case "svg": {
        const viewBox = form(
          /^\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+\s*$/,
          100,
        )(props.viewBox);
        if (!viewBox) throw new TemplateError('An Svg needs a viewBox such as "0 0 24 24"');
        const style = this.style(props.style, "Svg");
        if (style.display === "none") return null;
        for (const name of ["width", "height"]) {
          const size = length(props[name]);
          if (size !== undefined) style[name] ??= size;
        }
        return {
          type: "SVG",
          box: {},
          style: this.shrink(style, inherited),
          props: {
            viewBox,
            ...(props.cover === true && { preserveAspectRatio: "xMidYMid slice" }),
          },
          children: this.drawing(children, depth + 1),
        };
      }
      default:
        throw new TemplateError(
          `<${String(type).slice(0, 40)}> does not exist here. Use what @unite/kit has, such as Box, Text and Image`,
        );
    }
  }

  /** What is below each other keeps its height, or a text would be cut without a word. What is next to each other gives way. */
  private shrink(style: Style, { isRow }: Inherited): Style {
    return { flexShrink: isRow ? 1 : 0, ...style };
  }

  private drawing(children: unknown, depth: number): Node[] {
    if (!Array.isArray(children)) return [];
    return children.map((child: Described) => {
      this.count(depth);
      const type = typeof child === "string" ? undefined : DRAWN[child?.type];
      if (!type || typeof child === "string" || type === "SVG")
        throw new TemplateError(
          "Only shapes can be inside of an Svg, such as Path, Rect and Circle",
        );
      const props: Record<string, unknown> = {};
      for (const [name, value] of Object.entries(child.props ?? {})) {
        if (value === undefined || value === null) continue;
        const checked = Object.hasOwn(DRAWN_CHECKS, name) ? DRAWN_CHECKS[name]?.(value) : undefined;
        if (checked === undefined)
          throw new TemplateError(
            `<${child.type}> cannot have ${name.slice(0, 40)}: ${JSON.stringify(value)?.slice(0, 80)}`,
          );
        props[name] = checked;
      }
      return { type, box: {}, style: {}, props, children: this.drawing(child.children, depth + 1) };
    });
  }

  private text(
    element: Exclude<Described, string>,
    inherited: Inherited,
    depth: number,
    isInside = false,
  ): Node | null {
    const { type, props, children } = element;
    const style = this.style(props.style, type === "link" ? "Link" : "Text");
    if (style.display === "none") return null;
    const family = Array.isArray(style.fontFamily)
      ? (style.fontFamily[0] as string)
      : inherited.family;
    const size = Number(style.fontSize ?? inherited.size);
    // The library hands on the height of a line in points, and not how many times the size of the words it is.
    if (!isInside) {
      style.lineHeight ??= inherited.line;
      style.fontSize ??= inherited.size;
    }
    const inside = { family, size, line: inherited.line, isRow: false };
    const node: Node = {
      type: "TEXT",
      box: {},
      style: isInside ? style : this.shrink(style, inherited),
      props: {},
      children: [],
    };
    if (type === "link") {
      const { href } = props;
      if (typeof href !== "string" || href.length > 2_000 || !HREF.test(href))
        throw new TemplateError(
          `A Link leads to https://, mailto: or tel:, not to ${JSON.stringify(href)?.slice(0, 80)}`,
        );
      node.props.src = href;
    }
    if (type === "pagenumber") {
      if (isInside) throw new TemplateError("A PageNumber stands on its own, not inside of a Text");
      const format =
        typeof props.format === "string"
          ? this.fonts.clean(props.format.slice(0, 200), family)
          : "{page}";
      // The library sets such a text several times, and multiplies the height of a line each time. This keeps the one of the font.
      node.style.lineHeight = "";
      Object.assign(node.props, {
        fixed: true,
        render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages?: number }) => ({
          type: "TEXT_INSTANCE",
          value:
            props.unlessSingle === true && totalPages === 1
              ? ""
              : format
                  .replace("{page}", String(pageNumber))
                  .replace("{pages}", String(totalPages ?? pageNumber)),
        }),
      });
      return node;
    }
    for (const child of children) {
      this.count(depth);
      const words = wordsIn(child);
      if (words !== undefined) {
        this.letters += words.length;
        if (this.letters > MAX_LETTERS) throw new TemplateError("There are too many words");
        node.children.push({ type: "TEXT_INSTANCE", value: this.fonts.clean(words, family) });
        continue;
      }
      const { type: kind } = child as Exclude<Described, string>;
      if (!["text", "link", "pagenumber"].includes(kind))
        throw new TemplateError(
          `Inside of a <Text> there can only be words, <Text> and <Link>, not <${String(kind).slice(0, 40)}>`,
        );
      const part = this.text(child as Exclude<Described, string>, inside, depth + 1, true);
      if (part) node.children.push(part);
    }
    if (isInside) return node;
    const [only] = node.children;
    if (
      only &&
      "value" in only &&
      node.children.length === 1 &&
      only.value.length > LONG &&
      props.together !== true &&
      ![props.style].flat(5).some((each) => (each as Style | undefined)?.maxLines)
    )
      return this.inParts(node, only.value, props, inherited);
    const given = Object.assign(
      {},
      ...[props.style].flat(5).filter((each) => each && typeof each === "object"),
    ) as Style;
    const maxLines = isNumber(given.maxLines) ? given.maxLines : undefined;
    this.marks.push({ words: textOf(node), ...(maxLines !== undefined && { maxLines }) });
    Object.assign(node.props, this.flow(props), {
      mark: this.marks.length - 1,
      hyphenationCallback: size > 14 ? this.large : this.small,
    });
    return node;
  }

  /** With every new page, the library works out all of a text once more. Hundreds of lines would take minutes. */
  private inParts(
    { style }: Node,
    words: string,
    props: Record<string, unknown>,
    inherited: Inherited,
  ): Node {
    const [ofWords, ofBox]: [Style, Style] = [{}, {}];
    for (const [name, value] of Object.entries(style))
      (/^(color|font|letter|line|text)/.test(name) ? ofWords : ofBox)[name] = value;
    const parts: string[] = [];
    for (let rest = words; rest; ) {
      const cut = rest.slice(0, PART);
      const end =
        rest.length <= PART
          ? rest.length
          : [cut.lastIndexOf("\n") + 1, cut.lastIndexOf(" ") + 1].find((at) => at > PART / 2);
      parts.push(rest.slice(0, end ?? PART));
      rest = rest.slice(end ?? PART);
    }
    const size = Number(style.fontSize ?? inherited.size);
    return {
      type: "VIEW",
      box: {},
      style: ofBox,
      props: this.flow(props),
      children: parts.map((part) => {
        const value = part.trimEnd();
        this.marks.push({ words: value });
        return {
          type: "TEXT",
          box: {},
          // What letters do to each other takes most of the time, and nobody sees it in so much text.
          style: { ...ofWords, flexShrink: 0, fontFeatureSettings: { calt: 0 } },
          props: {
            ...this.flow({}),
            mark: this.marks.length - 1,
            hyphenationCallback: size > 14 ? this.large : this.small,
          },
          children: [{ type: "TEXT_INSTANCE" as const, value }],
        };
      }),
    };
  }
}
/**
 * The library never moves on what is first in a box, for nothing would be left there. So a heading at the start of one would
 * stay alone at the end of a page. With something before it that nobody sees, it goes on, and what it is the heading of as well.
 */
function movable(children: Node[], style: Style): Node[] {
  const isPlain =
    !style.gap &&
    !style.rowGap &&
    !style.backgroundColor &&
    !String(style.flexDirection ?? "").startsWith("row") &&
    !Object.keys(style).some((name) =>
      /^(border\w*Width|height|position|flex$|justify)/.test(name),
    );
  if (!isPlain || !children[0]?.props.minPresenceAhead) return children;
  return [{ type: "VIEW", box: {}, style: { height: 0 }, props: {}, children: [] }, ...children];
}

interface Inherited {
  family: string;
  size: number;
  line: number;
  isRow: boolean;
}

/** The words themselves, as React leaves them in the tree, or nothing if it is an element. */
function wordsIn(child: unknown): string | undefined {
  if (typeof child === "string") return child;
  if (
    child &&
    typeof child === "object" &&
    typeof (child as { text?: unknown }).text === "string" &&
    !("type" in child)
  )
    return (child as { text: string }).text;
  if (child && typeof child === "object" && typeof (child as { type?: unknown }).type === "string")
    return undefined;
  throw new TemplateError("Something came out of it that is not an element");
}

const textOf = (node: Node | Words): string =>
  "value" in node ? node.value : node.children.map(textOf).join("");

/* ----------------------------------------------------------- does it fit? */

/** A little more than what comes from rounding. */
const TOLERANCE = 1.5;

interface Seen {
  kind: "height" | "width" | "lines";
  page: number;
  mark: Mark | undefined;
  lines?: number;
}

/** Looks at the finished pages: whatever is in the flow has to fit into what it is in, and every word has to be on its page. */
function inspect(pages: Node[], marks: Mark[], single: boolean[]) {
  const seen: Seen[] = [];
  const words: string[] = [];
  const linesOf = new Map<number, number>();
  const pageOf = new Map<number, number>();
  const lettersOf = new Map<number, number>();
  pages.forEach((page, index) => {
    const before = pages[index - 1];
    if (single[page.props.page as number] && before?.props.page === page.props.page) {
      const [first] = marksOn(page, true);
      seen.push({
        kind: "height",
        page: index - 1,
        mark: first === undefined ? undefined : marks[first],
      });
    }
    const [width, height] = [page.box.width ?? 0, page.box.height ?? 0];
    const padding = (side: string) =>
      Number((page.box as Record<string, number>)[`padding${side}`] ?? 0);
    const walk = (
      node: Node,
      x: number,
      y: number,
      bottom: number,
      isVisible: boolean,
      color: string,
      ground: string,
    ) => {
      const { box, style, lines } = node;
      const [left, top] = [x + (box.left ?? 0), y + (box.top ?? 0)];
      const isFree = style.position === "absolute";
      const isTurned = Boolean(style.transform);
      const limit = isFree ? height : bottom;
      const visible = isVisible && Number(style.opacity ?? 1) >= 0.2;
      const ink = colorOf(style.color) ?? color;
      const own = colorOf(style.backgroundColor);
      const behind = !own || own === "none" ? ground : own;
      const mark = marks[node.props.mark as number];
      if (node.type === "TEXT" && lines) {
        const tall = lines.reduce((sum, line) => sum + line.box.height, 0);
        const isThere =
          left < width - 2 && top < height - 2 && left > -2 && top > -2 && !isMoved(style);
        if (
          visible &&
          isThere &&
          Number(style.fontSize ?? 10) >= 4 &&
          ink !== "none" &&
          ink !== behind
        )
          words.push(lines.map((line) => line.string).join(" "));
        const isEmpty = lines.every((line) => !line.string.trim());
        if (mark) {
          const key = node.props.mark as number;
          linesOf.set(key, (linesOf.get(key) ?? 0) + lines.length);
          lettersOf.set(
            key,
            (lettersOf.get(key) ?? 0) + lettersIn(lines.map((line) => line.string).join("")),
          );
          pageOf.set(key, index);
        }
        if (!isEmpty && !isTurned) {
          if (top + tall > limit + TOLERANCE || top < -TOLERANCE)
            seen.push({ kind: "height", page: index, mark });
          const widest = Math.max(...lines.map(widthOf));
          if (
            widest > (box.width ?? 0) + TOLERANCE ||
            left + widest > width + TOLERANCE ||
            left < -TOLERANCE
          )
            seen.push({ kind: "width", page: index, mark });
        }
        return;
      }
      if (["IMAGE", "SVG"].includes(node.type)) {
        if (!isFree && !isTurned && top + (box.height ?? 0) > limit + TOLERANCE)
          seen.push({ kind: "height", page: index, mark: undefined });
        return;
      }
      const inner =
        node.type === "PAGE"
          ? height - padding("Bottom")
          : Math.min(limit, top + (box.height ?? 0));
      for (const child of node.children)
        if (!("value" in child))
          walk(
            child,
            node.type === "PAGE" ? 0 : left,
            node.type === "PAGE" ? 0 : top,
            isTurned ? Number.POSITIVE_INFINITY : inner,
            visible && !isMoved(style),
            ink,
            behind,
          );
    };
    walk(page, 0, 0, height, true, "#000000", "#ffffff");
  });
  for (const [index, lines] of linesOf) {
    const mark = marks[index];
    if (mark?.maxLines && lines > mark.maxLines) seen.push({ kind: "lines", page: 0, mark, lines });
  }
  // Where a text has a height, the library leaves out the lines that do not fit, without a word.
  for (const [index, letters] of lettersOf) {
    const mark = marks[index];
    if (mark && letters < lettersIn(mark.words))
      seen.push({ kind: "height", page: pageOf.get(index) ?? 0, mark });
  }
  return { seen, words: words.join("\n") };
}
const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000" };
/** As six digits, "none" if nobody can see it, and nothing if there is none. */
function colorOf(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const word = value.toLowerCase();
  if (word === "transparent") return "none";
  if (NAMED[word]) return NAMED[word];
  if (word.startsWith("#")) {
    const digits =
      word.length < 6 ? [...word.slice(1)].map((digit) => digit + digit) : [word.slice(1)];
    const long = digits.join("");
    return long.length === 8 && Number.parseInt(long.slice(6), 16) < 50
      ? "none"
      : `#${long.slice(0, 6)}`;
  }
  const [red = 0, green = 0, blue = 0, alpha = 1] = (word.match(/[\d.]+/g) ?? []).map(Number);
  if (alpha < 0.2) return "none";
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}
/** Not where it seems to be. Whatever is only turned is still there. */
const isMoved = ({ transform }: Style) =>
  // The library has made a list of it by now.
  transform !== undefined && /translate|scale|matrix/.test(JSON.stringify(transform));
const lettersIn = (words: string) => words.replace(/[\s\u00ad]/g, "").length;
const widthOf = ({ runs, string }: NonNullable<Node["lines"]>[number]) => {
  const all = runs.reduce(
    (sum, run) => sum + (run.positions ?? []).reduce((total, { xAdvance }) => total + xAdvance, 0),
    0,
  );
  // A space at the end of a line may hang over.
  // So may a hyphen, for which the library leaves only a little room.
  const last = /[\s-]$/.test(string) ? (runs.at(-1)?.positions?.at(-1)?.xAdvance ?? 0) : 0;
  // And spaces may be a third narrower than they are drawn, as the library counts on it.
  const spaces = runs.reduce(
    (sum, { positions = [], start = 0 }) =>
      sum +
      positions.reduce(
        (total, { xAdvance }, index) => total + (string[start + index] === " " ? xAdvance : 0),
        0,
      ),
    0,
  );
  return all - last - spaces / 3;
};

/* ------------------------------------------------------- where it comes from */

type Path = (string | number)[];
const plain = (words: string) =>
  words
    .replace(/\*\*|\*|\u00ad|\]\([^)]*\)|\[/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Every text of a config with the place it is at. */
function textsOf(config: unknown, path: Path = [], found: { path: Path; words: string }[] = []) {
  if (found.length > 5_000) return found;
  if (typeof config === "string") {
    const words = plain(config);
    if (words) found.push({ path, words });
  } else if (Array.isArray(config))
    for (const [index, each] of config.entries()) textsOf(each, [...path, index], found);
  else if (config && typeof config === "object")
    for (const [name, each] of Object.entries(config))
      if (name !== "layout") textsOf(each, [...path, name], found);
  return found;
}

/** The field with the most letters of what is shown there. Nothing if the words come from the template or the record. */
function fieldOf(words: string, texts: ReturnType<typeof textsOf>): Path | undefined {
  const shown = plain(words);
  if (!shown) return undefined;
  let best: { path: Path; score: number } | undefined;
  for (const { path, words: own } of texts) {
    const score =
      shown === own
        ? own.length * 2 + 2
        : own.length > 2 && shown.includes(own)
          ? own.length
          : shown.length > 12 && own.includes(shown)
            ? shown.length
            : 0;
    if (score > (best?.score ?? 0)) best = { path, score };
  }
  return best?.path;
}

const together = (paths: Path[]): Path => {
  const [first = [], ...others] = paths;
  let end = first.length;
  for (const path of others)
    while (first.slice(0, end).some((part, index) => part !== path[index])) end -= 1;
  return first.slice(0, end);
};

/** Says what to do about it, once for each field and page. */
function explain(
  seen: Seen[],
  pages: Node[],
  single: boolean[],
  marks: Mark[],
  config: unknown,
): Problem[] {
  const texts = textsOf(config);
  const problems = new Map<string, Problem>();
  const add = (problem: Problem) => {
    const key = JSON.stringify([
      problem.path,
      problem.code,
      problem.code === "page_full" && problem.values,
    ]);
    if (!problems.has(key)) problems.set(key, problem);
  };
  for (const { kind, page, mark, lines } of seen) {
    const field = mark && fieldOf(mark.words, texts);
    const start = mark ? `"${mark.words.replace(/\s+/g, " ").trim().slice(0, 60)}"` : "";
    if (kind === "lines")
      add({
        path: field ?? [],
        code: "too_many_lines",
        values: { max: mark?.maxLines ?? 0, lines: lines ?? 0, words: start },
        message: `Too long here: it takes ${lines} lines, and there is room for ${mark?.maxLines}. ${start}`,
      });
    else if (kind === "width")
      add({
        path: field ?? [],
        code: "too_wide",
        values: { page: page + 1, words: start },
        message: `A word is too wide for its place on page ${page + 1}. ${start}`,
      });
    else {
      // The whole page is what has to become shorter, not only what happens to be at its end.
      const index = pages[page]?.props.page as number;
      const onPage = marksOn(pages[page] as Node)
        .map((each) => fieldOf(marks[each]?.words ?? "", texts))
        .filter((path) => path !== undefined);
      const shared = single[index]
        ? together(onPage.filter((path) => path.length > 1 && path[0] === field?.[0]))
        : (field ?? []);
      add({
        path: shared.length > 1 ? shared : (field ?? shared),
        code: "page_full",
        values: { page: page + 1, words: start },
        message: `There is too much on page ${page + 1}: shorten it, or use one more page. It no longer fits from here: ${start || "a picture"}`,
      });
    }
  }
  return [...problems.values()].slice(0, 50);
}
/** The texts on a page, all of them or only those that are not repeated on each. */
const marksOn = (node: Node | Words, onlyFlow = false): number[] =>
  "value" in node || (onlyFlow && node.props.fixed)
    ? []
    : [
        ...(typeof node.props.mark === "number" ? [node.props.mark] : []),
        ...node.children.flatMap((child) => marksOn(child, onlyFlow)),
      ];

/* ------------------------------------------------------------------- all */

export async function paint(
  tree: unknown,
  look: Look,
  paper: Paper,
  config?: unknown,
): Promise<Painted> {
  const fonts = new Fonts(look);
  const arrange = async (loose: ReadonlySet<number>) => {
    const builder = new Builder(fonts, look.assets, paper.language, loose);
    const layout = await (
      layoutDocument as unknown as (root: Node, fonts: object) => Promise<Node>
    )(builder.document(tree), fonts.store);
    return { builder, layout, pages: layout.children as Node[] };
  };
  let arranged = await arrange(new Set());
  // What should stay together, but is longer than a page, would be cut off at its end.
  const loose = tallerThanPage(arranged.pages);
  if (loose.size) arranged = await arrange(loose);
  const { builder, layout, pages } = arranged;
  if (pages.length > MAX_PAGES) throw new TemplateError(`There are more than ${MAX_PAGES} pages`);
  const { seen, words } = inspect(pages, builder.marks, builder.single);
  const date = new Date(`${paper.date}T12:00:00Z`);
  const context = new PDFDocument({
    autoFirstPage: false,
    compress: true,
    pdfVersion: "1.7",
    lang: paper.language,
    displayTitle: true,
    info: {
      Title: paper.title,
      Author: paper.author,
      Creator: "unite",
      Producer: "unite",
      CreationDate: date,
      ModDate: date,
    },
  } as PDFKit.PDFDocumentOptions);
  const parts: Buffer[] = [];
  const done = new Promise<void>((resolve, reject) => {
    context.on("data", (part: Buffer) => parts.push(part));
    context.on("end", resolve);
    context.on("error", reject);
  });
  (renderDocument as unknown as (context: object, layout: object) => void)(context, layout);
  await done;
  return {
    pdf: Buffer.concat(parts),
    pages: pages.length,
    problems: [
      ...picturesIn(builder.problems, config),
      ...explain(seen, pages, builder.single, builder.marks, config),
    ],
    missing: [...fonts.unknown].join("").slice(0, 200),
    words,
  };
}

function tallerThanPage(pages: Node[]) {
  const found = new Set<number>();
  for (const { box, children } of pages) {
    const { paddingTop = 0, paddingBottom = 0 } = box as Record<string, number>;
    const room = (box.height ?? 0) - paddingTop - paddingBottom;
    const walk = (node: Node | Words) => {
      if ("value" in node) return;
      if (node.props.wrap === false && (node.box?.height ?? 0) > room)
        found.add(node.props.flow as number);
      node.children?.forEach(walk);
    };
    children.forEach(walk);
  }
  return found;
}

/** Says which field the picture that is not there belongs to. */
function picturesIn(problems: Problem[], config: unknown): Problem[] {
  const texts = textsOf(config);
  return problems.map((problem) => ({
    ...problem,
    path: texts.find(({ words }) => words === problem.path[0])?.path ?? [],
  }));
}
