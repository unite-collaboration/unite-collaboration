import { Fragment, type ReactNode } from "react";
import { Link, Text } from "./elements.js";
import type { Block, InlineContent, InlineText, TableContent } from "./source.js";
import type { Style } from "./style.js";

export interface InlineStyles {
  bold?: Style;
  italic?: Style;
  link?: Style;
  code?: Style;
}
const usual: Required<InlineStyles> = {
  bold: { fontWeight: 600 },
  italic: { fontStyle: "italic" },
  link: { textDecoration: "underline" },
  code: {},
};

const MARKS = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(((?:https:\/\/|mailto:|tel:)[^\s)]+)\)/g;

/** Words with `**bold**`, `*italic*` and `[links](https://…)` in them. Inside of a `Text`. */
export function Inline({
  children,
  styles,
}: {
  children: string;
  styles?: InlineStyles;
}): ReactNode {
  const { bold, italic, link } = { ...usual, ...styles };
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of children.matchAll(MARKS)) {
    const [all, strong, slanted, title, href] = match;
    if (match.index > end) parts.push(children.slice(end, match.index));
    end = match.index + all.length;
    const key = match.index;
    if (strong)
      parts.push(
        <Text key={key} style={bold}>
          {strong}
        </Text>,
      );
    else if (slanted)
      parts.push(
        <Text key={key} style={italic}>
          {slanted}
        </Text>,
      );
    else if (href)
      parts.push(
        <Link key={key} href={href} style={link}>
          {title}
        </Link>,
      );
  }
  parts.push(children.slice(end));
  return parts;
}

/** The same without its marks, such as for the title of a page. */
export const plainWords = (words: string) =>
  words.replace(MARKS, (_, strong, slanted, title) => strong ?? slanted ?? title);

export function RichWords({
  content,
  styles,
}: {
  content: Block["content"];
  styles?: InlineStyles;
}) {
  const { bold, italic, link, code } = { ...usual, ...styles };
  if (!content) return null;
  if (typeof content === "string") return <>{content}</>;
  if (!Array.isArray(content)) return null;
  const styled = ({ text, styles: given }: InlineText, key: number) => {
    const style: Style = {
      ...(given.bold && bold),
      ...(given.italic && italic),
      ...(given.code && code),
      ...(given.underline && { textDecoration: "underline" }),
      ...(given.strike && { textDecoration: "line-through" }),
    };
    return Object.keys(style).length ? (
      <Text key={key} style={style}>
        {text}
      </Text>
    ) : (
      <Fragment key={key}>{text}</Fragment>
    );
  };
  return (
    <>
      {content.map((part, key) => {
        if (part.type === "text") return styled(part, key);
        if (part.type === "mention") return <Fragment key={key}>{part.props.title}</Fragment>;
        const words = part.content.map(styled);
        return /^(https:\/\/|mailto:|tel:)/.test(part.href) ? (
          <Link key={key} href={part.href} style={link}>
            {words}
          </Link>
        ) : (
          <Fragment key={key}>{words}</Fragment>
        );
      })}
    </>
  );
}

const cellsOf = (row: TableContent["rows"][number]): InlineContent[][] =>
  row.cells.map((cell) => (Array.isArray(cell) ? cell : cell.content));

/** How each kind of block looks. A design system decides that once, and all its templates can show texts from unite. */
export interface BlockLooks {
  paragraph(words: ReactNode, block: Block): ReactNode;
  heading(words: ReactNode, level: 1 | 2 | 3, block: Block): ReactNode;
  /** `mark` is a bullet, a number with a dot, or a tick. `inside` is what is indented below it. */
  item(
    mark: { kind: "bullet" | "number" | "check"; number: number; checked: boolean },
    words: ReactNode,
    inside: ReactNode,
  ): ReactNode;
  quote(words: ReactNode, inside: ReactNode): ReactNode;
  callout(icon: string, words: ReactNode, inside: ReactNode): ReactNode;
  table(rows: ReactNode[][], headRows: number): ReactNode;
  code(words: ReactNode): ReactNode;
  divider(): ReactNode;
  /** A picture in the text. `src` goes to `Image`. */
  picture(src: string, caption: string): ReactNode;
}

const FILE = /^\/api\/files\/([0-9a-f-]{36})\/content$/;

/** What is deeper inside of something else is not indented any further, or no room would be left for words. */
const MAX_LEVELS = 7;
/** With more, a table has no room for words, and each row becomes a paragraph. */
const MAX_COLUMNS = 9;

/** A text from unite, such as `record.text`. */
export function Blocks({
  blocks,
  looks,
  styles,
}: {
  blocks: readonly Block[];
  looks: BlockLooks;
  styles?: InlineStyles;
}): ReactNode {
  return <Level blocks={blocks} looks={looks} level={0} {...(styles && { styles })} />;
}
function Level({
  blocks,
  looks,
  styles,
  level: depth,
}: {
  blocks: readonly Block[];
  looks: BlockLooks;
  styles?: InlineStyles;
  level: number;
}): ReactNode {
  let count = 0;
  const isDeepest = depth >= MAX_LEVELS;
  return blocks.map((block) => {
    const { type, props, content, id } = block;
    count = type === "numberedListItem" ? (count ? count + 1 : Number(props.start ?? 1)) : 0;
    const words = <RichWords content={content} {...(styles && { styles })} />;
    const below = block.children.length ? (
      <Level
        blocks={block.children}
        looks={looks}
        level={isDeepest ? depth : depth + 1}
        {...(styles && { styles })}
      />
    ) : null;
    const inside = isDeepest ? null : below;
    const isEmpty = !content || (Array.isArray(content) && !content.length);
    const draw = (): ReactNode => {
      const level = Math.min(3, Math.max(1, Number(props.level ?? 1))) as 1 | 2 | 3;
      switch (type) {
        case "heading":
          return (
            <>
              {looks.heading(words, level, block)}
              {inside}
            </>
          );
        case "bulletListItem":
        case "toggleListItem":
          return looks.item({ kind: "bullet", number: 0, checked: false }, words, inside);
        case "numberedListItem":
          return looks.item({ kind: "number", number: count, checked: false }, words, inside);
        case "checkListItem":
          return looks.item(
            { kind: "check", number: 0, checked: props.checked === true },
            words,
            inside,
          );
        case "quote":
          return looks.quote(words, inside);
        case "callout":
          return looks.callout(String(props.icon ?? props.emoji ?? ""), words, inside);
        case "codeBlock":
          return looks.code(words);
        case "divider":
          return looks.divider();
        case "table": {
          const table = content as TableContent;
          const rows = table.rows.map((row) =>
            // biome-ignore lint/suspicious/noArrayIndexKey: cells have nothing else
            cellsOf(row).map((cell, index) => (
              <RichWords key={index} content={cell} {...(styles && { styles })} />
            )),
          );
          if (rows.every((row) => row.length <= MAX_COLUMNS))
            return looks.table(rows, table.headerRows ?? 0);
          return rows.map((row, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have nothing else
            <Fragment key={at}>
              {looks.paragraph(
                row.flatMap((cell, index) => (index ? [" · ", cell] : [cell])),
                block,
              )}
            </Fragment>
          ));
        }
        case "image": {
          const file = FILE.exec(String(props.url ?? ""))?.[1];
          return file ? looks.picture(file, String(props.caption ?? "")) : null;
        }
        case "video":
        case "audio":
        case "file":
          return null;
        default:
          return isEmpty && !below ? null : (
            <>
              {!isEmpty && looks.paragraph(words, block)}
              {inside}
            </>
          );
      }
    };
    return (
      <Fragment key={id}>
        {draw()}
        {isDeepest && below}
      </Fragment>
    );
  });
}

/** Only the words of a block, for a title that is worked out from a text. */
export function wordsOf({ content }: Pick<Block, "content">): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (!Array.isArray(content))
    return content.rows
      .map((row) =>
        cellsOf(row)
          .map((cell) => wordsOf({ content: cell }))
          .join(" "),
      )
      .join("\n");
  return content
    .map((part) =>
      part.type === "text"
        ? part.text
        : part.type === "mention"
          ? part.props.title
          : part.content.map(({ text }) => text).join(""),
    )
    .join("");
}

export interface Section {
  title: string;
  /** What is below the heading, without the headings of the next section. */
  blocks: Block[];
  /** Plain paragraphs, the entries of lists, and quotes. Tables are only in `blocks`. */
  paragraphs: string[];
  points: string[];
  quotes: string[];
  /** The first picture, for an `image` field. */
  picture: string;
}

/** Cuts a text at its headings. What is before the first one has an empty title. For `start` of a template. */
export function sectionsOf(blocks: readonly Block[]): Section[] {
  const sections: Section[] = [];
  const add = (title: string) => {
    const section: Section = {
      title,
      blocks: [],
      paragraphs: [],
      points: [],
      quotes: [],
      picture: "",
    };
    sections.push(section);
    return section;
  };
  let current: Section | undefined;
  for (const block of blocks) {
    if (block.type === "heading") {
      current = add(wordsOf(block).trim());
      continue;
    }
    const words = wordsOf(block).trim();
    const file = block.type === "image" ? FILE.exec(String(block.props.url ?? ""))?.[1] : undefined;
    if (!words && !file && !block.children.length) continue;
    current ??= add("");
    current.blocks.push(block);
    if (file) current.picture ||= file;
    else if (/ListItem$/.test(block.type)) current.points.push(words);
    else if (block.type === "quote") current.quotes.push(words);
    else if (words && block.type !== "table") current.paragraphs.push(words);
  }
  return sections;
}

/** As many whole sentences or words as fit into so many letters. For `start`: what people wrote is never cut in a page. */
export function shorten(words: string, max: number): string {
  const clean = words.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (sentence > max / 2) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, Math.max(cut.slice(0, max - 1).lastIndexOf(" "), 1)).trimEnd()}…`;
}
