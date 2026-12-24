import { randomUUID } from "node:crypto";
import {
  type CalloutColor,
  calloutColors,
  calloutConfig,
  entityTypes,
  MEMBER,
  mentionConfig,
} from "@unite/contracts";
import type {
  BlockContent,
  DefinitionContent,
  ListItem,
  Nodes,
  Paragraph,
  PhrasingContent,
  RootContent,
  TableRow,
} from "mdast";
import { fromMarkdown as parse } from "mdast-util-from-markdown";
import { gfmFromMarkdown, gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown as print } from "mdast-util-to-markdown";
import { gfm } from "micromark-extension-gfm";

/*
 * Turns blocks into Markdown and back. The converter of BlockNote loses what Markdown has no words for, so
 * this has its own ones: toggles are `<details>`, callouts are `> [!NOTE]`, and mentions are links to
 * `unite:`. Whatever this writes, it reads back as the same blocks.
 */

interface Styles {
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  code?: boolean;
}
interface StyledText {
  type: "text";
  text: string;
  styles: Styles;
}
interface Link {
  type: "link";
  href: string;
  content: StyledText[];
}
export interface MentionProps {
  entity: string;
  id: string;
  title: string;
}
interface Mention {
  type: typeof mentionConfig.type;
  props: MentionProps;
}
export type Inline = StyledText | Link | Mention;
interface Cell {
  type: "tableCell";
  content: Inline[];
  props: object;
}
interface Table {
  type: "tableContent";
  headerRows?: number;
  rows: { cells: (Cell | Inline[])[] }[];
}

/** A block as BlockNote describes it. Props that are left out have their usual value. */
export interface PlainBlock {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content?: Inline[] | Table | string | undefined;
  children: PlainBlock[];
}

const FILE_ADDRESS = /^\/api\/files\/[0-9a-f-]{36}\/content$/;
const OPEN = /^<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*$/i;
const CLOSE = /^<\/details>\s*$/i;

/* Writing */

const inlineOf = ({ content }: PlainBlock): Inline[] => (Array.isArray(content) ? content : []);

export function toMarkdown(blocks: readonly PlainBlock[]): string {
  return printNodes(writeAll(blocks));
}

const printNodes = (children: RootContent[]) =>
  print(
    { type: "root", children },
    {
      bullet: "*",
      emphasis: "*",
      rule: "-",
      extensions: [gfmToMarkdown({ tablePipeAlign: false })],
    },
  );

const isList = ({ type }: PlainBlock) => /^(bullet|numbered|check)ListItem$/.test(type);
const isOrdered = ({ type }: PlainBlock) => type === "numberedListItem";

function writeAll(blocks: readonly PlainBlock[]): RootContent[] {
  const nodes: RootContent[] = [];
  for (const [index, block] of blocks.entries()) {
    const before = blocks[index - 1];
    const last = nodes.at(-1);
    if (!isList(block)) nodes.push(...write(block));
    else if (
      before &&
      isList(before) &&
      isOrdered(before) === isOrdered(block) &&
      last?.type === "list"
    ) {
      last.children.push(writeItem(block));
    } else {
      nodes.push({
        type: "list",
        ordered: isOrdered(block),
        start: isOrdered(block) ? Number(block.props.start ?? 1) : null,
        spread: false,
        children: [writeItem(block)],
      });
    }
  }
  return nodes;
}

function writeItem(block: PlainBlock): ListItem {
  const children = writeAll(block.children);
  const content = writeInline(inlineOf(block));
  // Without anything of its own, what is inside would otherwise be taken for it.
  if (content.length || !children.length)
    children.unshift({ type: "paragraph", children: content });
  return {
    type: "listItem",
    spread: children.some(({ type }, index) => index > 0 && type !== "list"),
    checked: block.type === "checkListItem" ? block.props.checked === true : null,
    children: children as ListItem["children"],
  };
}

function write(block: PlainBlock): RootContent[] {
  const { type, props } = block;
  const content = writeInline(inlineOf(block));
  const inside = () => writeAll(block.children);
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  switch (type) {
    case "heading": {
      const depth = Math.min(6, Math.max(1, Number(props.level ?? 1))) as 1;
      if (props.isToggleable) return toggle("#".repeat(depth), content, inside());
      return [{ type: "heading", depth, children: content }, ...inside()];
    }
    case "toggleListItem":
      return toggle("", content, inside());
    case calloutConfig.type: {
      const about = [props.icon, props.color].map(text).filter(Boolean).join(" ");
      const start: PhrasingContent = { type: "html", value: `[!NOTE] ${about}`.trim() };
      const first: PhrasingContent[] = content.length ? [{ type: "text", value: "\n" }] : [];
      const children = [
        { type: "paragraph", children: [start, ...first, ...content] },
        ...inside(),
      ] as (BlockContent | DefinitionContent)[];
      return [{ type: "blockquote", children }];
    }
    case "quote":
      return [
        {
          type: "blockquote",
          children: [{ type: "paragraph", children: content }, ...inside()] as BlockContent[],
        },
      ];
    case "codeBlock": {
      const code = Array.isArray(block.content)
        ? block.content.map((part) => ("text" in part ? part.text : "")).join("")
        : text(block.content);
      const lang = text(props.language);
      return [{ type: "code", lang: lang && lang !== "text" ? lang : null, value: code }];
    }
    case "divider":
      return [{ type: "thematicBreak" }];
    case "image":
    case "video":
    case "audio":
    case "file":
      return [writeFile(type, text(props.url), text(props.name), text(props.caption)), ...inside()];
    case "table":
      return [writeTable(block.content as Table)];
    default:
      return [
        ...(content.length ? [{ type: "paragraph", children: content } as Paragraph] : []),
        ...inside(),
      ];
  }
}

function toggle(level: string, content: PhrasingContent[], inside: RootContent[]): RootContent[] {
  const line = printNodes([{ type: "paragraph", children: content }]).trim();
  const title = line.replace(/\\?\n/g, "<br>");
  const summary = [level, title].filter(Boolean).join(" ");
  return [
    { type: "html", value: `<details><summary>${summary}</summary>` },
    ...inside,
    { type: "html", value: "</details>" },
  ];
}

function writeFile(type: string, url: string, name: string, caption: string): RootContent {
  const title = caption || null;
  const child: PhrasingContent =
    type === "image" || type === "video"
      ? { type: "image", url, alt: name, title }
      : { type: "link", url, title, children: [{ type: "text", value: name || url }] };
  return { type: "paragraph", children: [child] };
}

function writeTable({ rows }: Table): RootContent {
  const width = Math.max(1, ...rows.map(({ cells }) => cells.length));
  return {
    type: "table",
    children: rows.map(
      ({ cells }): TableRow => ({
        type: "tableRow",
        children: Array.from({ length: width }, (_, index) => {
          const cell = cells[index];
          const content = Array.isArray(cell) ? cell : (cell?.content ?? []);
          // A line in a table is a line.
          return { type: "tableCell", children: writeInline(content, "<br>") };
        }),
      }),
    ),
  };
}

const marks = [
  ["bold", "strong"],
  ["italic", "emphasis"],
  ["strike", "delete"],
] as const;

function writeInline(content: readonly Inline[], lineBreak?: string): PhrasingContent[] {
  // The editor counts a new line to the words before it. Around it, marks would not work.
  const lines = content.flatMap((item): Inline[] =>
    item.type === "text"
      ? item.text
          .split(/(\n)/)
          .filter(Boolean)
          .map((text) => ({ ...item, text, styles: text === "\n" ? {} : item.styles }))
      : [item],
  );
  return writeRun(lines, [...marks], lineBreak);
}

/** One mark around as much as possible, so that `**a *b* c**` does not fall into three parts. */
function writeRun(
  content: readonly Inline[],
  open: (typeof marks)[number][],
  lineBreak: string | undefined,
): PhrasingContent[] {
  const nodes: PhrasingContent[] = [];
  for (let index = 0; index < content.length; ) {
    const item = content[index] as Inline;
    const mark = item.type === "text" && open.find(([style]) => item.styles[style]);
    if (!mark) {
      nodes.push(...writeOne(item, lineBreak));
      index++;
      continue;
    }
    const [style, type] = mark;
    let end = index;
    for (; end < content.length; end++) {
      const next = content[end] as Inline;
      if (next.type !== "text" || !next.styles[style]) break;
    }
    const inner = writeRun(
      content.slice(index, end),
      open.filter((each) => each !== mark),
      lineBreak,
    );
    nodes.push(...aroundWords(inner, type));
    index = end;
  }
  return nodes;
}

/** Marks do not work next to a space: `** a**` is not bold. So spaces stay outside. */
function aroundWords(inner: PhrasingContent[], type: (typeof marks)[number][1]): PhrasingContent[] {
  const [first, last] = [inner[0], inner.at(-1)];
  let [before, after] = ["", ""];
  if (first?.type === "text") {
    before = first.value.match(/^\s+/)?.[0] ?? "";
    first.value = first.value.slice(before.length);
  }
  if (last?.type === "text") {
    after = last.value.match(/\s+$/)?.[0] ?? "";
    last.value = last.value.slice(0, last.value.length - after.length);
  }
  const rest = inner.filter((node) => node.type !== "text" || node.value);
  const space = (value: string): PhrasingContent[] => (value ? [{ type: "text", value }] : []);
  return [
    ...space(before),
    ...(rest.length ? [{ type, children: rest } as PhrasingContent] : []),
    ...space(after),
  ];
}

function writeOne(item: Inline, lineBreak: string | undefined): PhrasingContent[] {
  if (item.type === "mention") {
    const { entity, id, title } = item.props;
    const url = `unite:${entity}/${id}`;
    return [{ type: "link", url, children: [{ type: "text", value: title || id }] }];
  }
  if (item.type === "link") {
    return [{ type: "link", url: item.href, children: writeInline(item.content) as [] }];
  }
  const { text, styles } = item;
  if (text === "\n") return [lineBreak ? { type: "html", value: lineBreak } : { type: "break" }];
  const node: PhrasingContent = styles.code
    ? { type: "inlineCode", value: text }
    : { type: "text", value: text };
  if (!styles.underline) return [node];
  return [{ type: "html", value: "<u>" }, node, { type: "html", value: "</u>" }];
}

/* Reading */

/**
 * Tags of toggles get lines of their own. Otherwise, everything up to the next empty line would be HTML and not
 * Markdown. Code stays as it is.
 */
function separateToggles(markdown: string): string {
  let fence = "";
  return markdown
    .split("\n")
    .flatMap((line) => {
      const mark = line.match(/^[\s>]*(?:[*+-]\s+|\d+[.)]\s+)*(`{3,}|~{3,})/)?.[1];
      if (fence) {
        if (mark?.startsWith(fence) && line.trimEnd().endsWith(mark)) fence = "";
        return [line];
      }
      if (mark) {
        fence = mark;
        return [line];
      }
      if (!/<\/?details/i.test(line)) return [line];
      const prefix = line.match(/^[\s>]*/)?.[0] ?? "";
      const parts = line
        .slice(prefix.length)
        .split(/(<details[^>]*>\s*<summary>.*?<\/summary>|<\/details>)/i)
        .map((part) => part.trim())
        .filter(Boolean);
      const isTag = (part: string) => OPEN.test(part) || CLOSE.test(part);
      if (!parts.some(isTag)) return [line];
      const empty = prefix.trimEnd();
      return [empty, ...parts.flatMap((part) => [prefix + part, empty])];
    })
    .join("\n");
}

/** A toggle that is a heading is written with `##`. Many write HTML there instead. */
const readHeading = (title: string) =>
  title.replace(
    /^<h([1-6])>\s*(.*?)\s*<\/h\1>$/i,
    (_all, level: string, words: string) => `${"#".repeat(Number(level))} ${words}`,
  );

/** `<details>` and `<summary>` may also be on lines of their own. */
const joinSummaries = (markdown: string) =>
  markdown.replace(
    /<details([^>\n]*)>[\s>]*<summary>([\s\S]*?)<\/summary>/gi,
    (_all, attributes: string, title: string) =>
      `<details${attributes}><summary>${readHeading(title.trim().replace(/\s*\n[\s>]*/g, " "))}</summary>`,
  );

export function fromMarkdown(markdown: string): PlainBlock[] {
  const source = separateToggles(joinSummaries(markdown.replaceAll("\r\n", "\n")));
  const root = parse(source, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  return new Reader(root.children).read(root.children);
}

const block = (
  type: string,
  content: PlainBlock["content"],
  props: PlainBlock["props"] = {},
  children: PlainBlock[] = [],
): PlainBlock => ({ id: randomUUID(), type, props, content, children });

class Reader {
  private readonly addresses = new Map<string, string>();

  constructor(nodes: readonly Nodes[]) {
    const visit = (node: Nodes) => {
      if (node.type === "definition") this.addresses.set(node.identifier, node.url);
      if ("children" in node) for (const child of node.children) visit(child);
    };
    for (const node of nodes) visit(node);
  }

  read(nodes: readonly RootContent[]): PlainBlock[] {
    const blocks: PlainBlock[] = [];
    /** Toggles that are not closed yet, with the innermost last. */
    const open: PlainBlock[] = [];
    const add = (...found: PlainBlock[]) => (open.at(-1)?.children ?? blocks).push(...found);
    for (const node of nodes) {
      const title = node.type === "html" ? node.value.trim().match(OPEN)?.[1] : undefined;
      if (title !== undefined) {
        const toggled = this.readToggle(title);
        add(toggled);
        open.push(toggled);
      } else if (node.type === "html" && CLOSE.test(node.value.trim())) open.pop();
      else add(...this.readNode(node));
    }
    return blocks;
  }

  private readToggle(title: string): PlainBlock {
    const [, marks, rest] = title.trim().match(/^(#{1,6})(?:\s+|$)([\s\S]*)$/) ?? [];
    const content = this.readLine((marks ? rest : title.trim()) ?? "");
    return marks
      ? block("heading", content, { level: marks.length, isToggleable: true })
      : block("toggleListItem", content);
  }

  /** Text without blocks. A word in front keeps "1. Title" from becoming a list. */
  private readLine(text: string): Inline[] {
    if (!text) return [];
    const { children } = parse(`x${text}`, {
      extensions: [gfm()],
      mdastExtensions: [gfmFromMarkdown()],
    });
    const [first] = children;
    if (first?.type !== "paragraph" || children.length > 1) return [plain(text)];
    const [start] = first.children;
    if (start?.type !== "text") return [plain(text)];
    start.value = start.value.slice(1);
    return this.readInline(first.children);
  }

  private readNode(node: RootContent): PlainBlock[] {
    switch (node.type) {
      case "heading":
        return [block("heading", this.readInline(node.children), { level: node.depth })];
      case "paragraph":
        return this.readParagraph(node);
      case "blockquote":
        return [this.readQuote(node.children)];
      case "list":
        return node.children.map((item, index) => {
          const [content, children] = this.split(this.read(item.children as RootContent[]));
          if (typeof item.checked === "boolean") {
            return block("checkListItem", content, { checked: item.checked }, children);
          }
          if (!node.ordered) return block("bulletListItem", content, {}, children);
          const start = node.start ?? 1;
          const props = index === 0 && start !== 1 ? { start } : {};
          return block("numberedListItem", content, props, children);
        });
      case "code":
        return [block("codeBlock", node.value, { language: node.lang ?? "text" })];
      case "thematicBreak":
        return [block("divider", undefined)];
      case "table":
        return [
          block("table", {
            type: "tableContent",
            headerRows: 1,
            rows: node.children.map((row) => ({
              cells: row.children.map(({ children }) => ({
                type: "tableCell",
                content: this.readInline(children),
                props: {},
              })),
            })),
          }),
        ];
      case "html": {
        const text = node.value.replace(/<!--[\s\S]*?-->/g, "").trim();
        return text ? [block("paragraph", [plain(text)])] : [];
      }
      case "footnoteDefinition": {
        const [first, ...rest] = this.read(node.children);
        const label = plain(`[^${node.label ?? node.identifier}]: `);
        if (first?.type !== "paragraph") return [block("paragraph", [label]), ...this.read([])];
        return [{ ...first, content: [label, ...inlineOf(first)] }, ...rest];
      }
      default:
        return [];
    }
  }

  /** The first line of what is in a list or in a quote belongs to the block itself. */
  private split([first, ...rest]: PlainBlock[]): [Inline[], PlainBlock[]] {
    if (!first) return [[], []];
    if (first.type !== "paragraph") return [[], [first, ...rest]];
    return [inlineOf(first), [...first.children, ...rest]];
  }

  private readQuote(nodes: readonly RootContent[]): PlainBlock {
    const [first, ...others] = nodes;
    const about = first?.type === "paragraph" ? readCallout(first) : undefined;
    if (!about || first?.type !== "paragraph") {
      const [content, children] = this.split(this.read(nodes));
      return block("quote", content, {}, children);
    }
    const { rest, ...props } = about;
    const all = rest.length ? [{ ...first, children: rest }, ...others] : others;
    const [content, children] = this.split(this.read(all));
    return block(calloutConfig.type, content, props, children);
  }

  /** Pictures and files are blocks of their own. */
  private readParagraph({ children }: Paragraph): PlainBlock[] {
    const [only] = children;
    if (children.length === 1 && only?.type === "link" && FILE_ADDRESS.test(only.url)) {
      const name = this.readInline(only.children)
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("");
      return [block("file", undefined, { url: only.url, name, caption: only.title ?? "" })];
    }
    const blocks: PlainBlock[] = [];
    let line: PhrasingContent[] = [];
    const finish = () => {
      const content = trim(this.readInline(line));
      if (content.length) blocks.push(block("paragraph", content));
      line = [];
    };
    for (const child of children) {
      const url =
        child.type === "image"
          ? child.url
          : child.type === "imageReference"
            ? this.addresses.get(child.identifier)
            : undefined;
      if (url === undefined) {
        line.push(child);
        continue;
      }
      finish();
      const { alt, title } = child as { alt?: string | null; title?: string | null };
      blocks.push(block("image", undefined, { url, name: alt ?? "", caption: title ?? "" }));
    }
    finish();
    return blocks;
  }

  private readInline(nodes: readonly PhrasingContent[]): Inline[] {
    const found: Inline[] = [];
    let isUnderlined = false;
    const add = (text: string, styles: Styles) => {
      if (!text) return;
      const all = isUnderlined ? { ...styles, underline: true } : styles;
      const last = found.at(-1);
      if (last?.type === "text" && sameStyles(last.styles, all)) last.text += text;
      else found.push({ type: "text", text, styles: all });
    };
    const visit = (node: PhrasingContent, styles: Styles) => {
      switch (node.type) {
        case "text":
          // A line that was only broken to fit is no new line.
          return add(node.value.replace(/[ \t]*\n[ \t]*/g, " "), styles);
        case "break":
          return add("\n", styles);
        case "inlineCode":
          return add(node.value, { ...styles, code: true });
        case "strong":
        case "emphasis":
        case "delete": {
          const style = marks.find(([, type]) => type === node.type)?.[0] as "bold";
          for (const child of node.children) visit(child, { ...styles, [style]: true });
          return;
        }
        case "link":
        case "linkReference": {
          const href = node.type === "link" ? node.url : this.addresses.get(node.identifier);
          const content = this.readInline(node.children).filter((each) => each.type === "text");
          const title = content.map(({ text }) => text).join("");
          const mentioned = href && readMention(href, title);
          if (mentioned) found.push(mentioned);
          else if (href) {
            const styled = content.map((each) => ({
              ...each,
              styles: { ...styles, ...each.styles },
            }));
            found.push({ type: "link", href, content: styled });
          } else add(title, styles);
          return;
        }
        case "image":
          return add(node.alt ?? node.url, styles);
        case "footnoteReference":
          return add(`[^${node.label ?? node.identifier}]`, styles);
        case "html":
          if (/^<br\s*\/?>$/i.test(node.value)) add("\n", styles);
          else if (/^<u>$/i.test(node.value)) isUnderlined = true;
          else if (/^<\/u>$/i.test(node.value)) isUnderlined = false;
          else if (!node.value.startsWith("<!--")) add(node.value, styles);
          return;
        default:
          return;
      }
    };
    for (const node of nodes) visit(node, {});
    return found;
  }
}

const plain = (text: string): StyledText => ({ type: "text", text, styles: {} });

const sameStyles = (a: Styles, b: Styles) => {
  const names = (styles: Styles) =>
    Object.entries(styles)
      .filter(([, isOn]) => isOn)
      .map(([name]) => name)
      .toSorted()
      .join();
  return names(a) === names(b);
};

/** Without the spaces next to a picture that is a block of its own now. */
function trim(content: Inline[]): Inline[] {
  const trimmed = content.map((item, index) => {
    if (item.type !== "text" || item.styles.code) return item;
    let { text } = item;
    if (index === 0) text = text.trimStart();
    if (index === content.length - 1) text = text.trimEnd();
    return { ...item, text };
  });
  return trimmed.filter((item) => item.type !== "text" || item.text);
}

const MENTION = new RegExp(`^unite:(${[MEMBER, ...entityTypes].join("|")})/([0-9a-f-]{36})$`, "i");

function readMention(href: string, title: string): Mention | undefined {
  const [, entity, id] = href.match(MENTION) ?? [];
  if (!entity || !id) return undefined;
  const props = { entity: entity.toLowerCase(), id: id.toLowerCase(), title };
  return { type: mentionConfig.type, props };
}

/** How GitHub calls them, for texts from there. */
const kinds: Record<string, { icon: string; color: CalloutColor }> = {
  NOTE: { icon: "💡", color: "blue" },
  TIP: { icon: "💡", color: "green" },
  IMPORTANT: { icon: "❗", color: "violet" },
  WARNING: { icon: "⚠️", color: "amber" },
  CAUTION: { icon: "🛑", color: "red" },
};
// Every character fits only one way, or a long row of emojis would take forever. "ℹ" counts as a letter.
const CALLOUT = new RegExp(
  `^\\[!(${Object.keys(kinds).join("|")})\\](?:[ \\t]+((?:[^\\p{L}\\s]|(?=\\p{L})\\p{Extended_Pictographic}){1,32}))?(?:[ \\t]+(${calloutColors.join("|")}))?[ \\t]*(?:\\n|$)`,
  "iu",
);

function readCallout({ children }: Paragraph) {
  const [first, ...others] = children;
  if (first?.type !== "text") return undefined;
  const match = first.value.match(CALLOUT);
  if (!match) return undefined;
  const [line, kind = "NOTE", icon, color] = match;
  const usual = kinds[kind.toUpperCase()] ?? kinds.NOTE;
  const value = first.value.slice(line.length);
  let rest: PhrasingContent[] = value ? [{ ...first, value }, ...others] : others;
  // Nothing behind the marker but a line break.
  if (rest[0]?.type === "break") rest = rest.slice(1);
  return {
    // Whoever names only a colour wants no icon.
    icon: icon ?? (color ? "" : (usual?.icon ?? "")),
    color: color?.toLowerCase() ?? usual?.color ?? "blue",
    rest,
  };
}

/* Mentions */

/** Goes through everything that can name something, also in tables and inside of other blocks. */
function mapInline(
  blocks: readonly PlainBlock[],
  change: (inline: Inline) => Inline,
): PlainBlock[] {
  const all = (content: Inline[]) => content.map(change);
  return blocks.map((block) => {
    const { content } = block;
    const children = mapInline(block.children, change);
    if (Array.isArray(content)) return { ...block, children, content: all(content) };
    if (typeof content !== "object") return { ...block, children };
    const rows = content.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) =>
        Array.isArray(cell) ? all(cell) : { ...cell, content: all(cell.content) },
      ),
    }));
    return { ...block, children, content: { ...content, rows } };
  });
}

/** Who and what is named in these blocks. */
export function mentionsOf(blocks: readonly PlainBlock[]): MentionProps[] {
  const found: MentionProps[] = [];
  mapInline(blocks, (inline) => {
    if (inline.type === "mention") found.push(inline.props);
    return inline;
  });
  return found;
}

/** Gives whatever is named the title it has now. What is gone keeps its last one. */
export const withTitles = (
  blocks: readonly PlainBlock[],
  titles: ReadonlyMap<string, { entity: string; title: string }>,
): PlainBlock[] =>
  mapInline(blocks, (inline) => {
    const now = inline.type === "mention" ? titles.get(inline.props.id) : undefined;
    return now && inline.type === "mention"
      ? { ...inline, props: { ...inline.props, ...now } }
      : inline;
  });
