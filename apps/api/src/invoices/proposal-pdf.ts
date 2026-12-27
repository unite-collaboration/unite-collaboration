import {
  type EntityDataByType,
  FIRST_VERSION,
  type IssuedInvoice,
  type PaymentRhythm,
  paymentRhythms,
  totalOfInvoice,
} from "@unite/contracts";
import type { PDFDocument } from "pdf-lib";
import type { Inline, PlainBlock } from "../documents/markdown.js";
import {
  type Fonts,
  GREY,
  LEFT,
  Letter,
  MM,
  makeLasting,
  RIGHT,
  SIZE,
  startDocument,
} from "./letter.js";
import { dayIn, type Language, numberIn, taxNote, wordsIn } from "./texts.js";

type Proposal = EntityDataByType["proposal"];
type LineItem = EntityDataByType["line_item"];

export interface PrintedProposal extends Pick<IssuedInvoice, "seller" | "buyer" | "currency"> {
  proposal: Proposal;
  items: readonly LineItem[];
  /** What is written to the customer. */
  text: readonly PlainBlock[];
  language: Language;
  /** The day it has on it. */
  day: string;
  isSmallBusiness: boolean;
}

export const titleOfProposal = ({ proposal, language }: PrintedProposal) =>
  [
    [wordsIn(language).proposal, proposal.number].filter(Boolean).join(" "),
    // Only once there is another one, or it would be a riddle.
    proposal.version !== FIRST_VERSION && `${wordsIn(language).version} ${proposal.version}`,
  ]
    .filter(Boolean)
    .join(", ");

/** Draws a proposal the way an invoice looks, with its text above the items. */
export async function toProposalPdf(printed: PrintedProposal): Promise<Uint8Array> {
  const { doc, fonts } = await startDocument();
  new ProposalLetter(doc, fonts, printed).draw();
  await makeLasting(doc, {
    title: titleOfProposal(printed),
    author: printed.seller.name,
    language: printed.language,
    date: new Date(`${printed.day}T12:00:00Z`),
  });
  return doc.save({ useObjectStreams: false });
}

/** A word, and whether it stands out. */
interface Word {
  text: string;
  isBold: boolean;
}

const WIDTH = RIGHT - LEFT;
const INDENT = 5 * MM;
/** What is deeper inside of something else is not indented any further, or no room would be left for words. */
const MAX_INDENT = WIDTH / 2;
/** With more, a table has no room for words, and each row becomes a line of text. */
const MAX_COLUMNS = 8;
const HEADINGS = [13, 11.5, 10.5];

class ProposalLetter extends Letter {
  constructor(
    doc: PDFDocument,
    fonts: Fonts,
    private readonly printed: PrintedProposal,
  ) {
    super(doc, fonts, printed);
  }

  draw() {
    const { proposal, text, isSmallBusiness, language, seller } = this.printed;
    this.addPage();
    this.drawHead({
      title: titleOfProposal(this.printed),
      subtitle: proposal.title,
      facts: this.facts(),
    });
    const shown = text.filter((block) => !isBlank(block));
    if (shown.length) {
      this.y -= 8;
      this.drawBlocks(shown, 0);
    }
    this.y -= 22;
    this.drawGroups();
    if (isSmallBusiness) {
      this.y -= 14;
      this.paragraph(`${taxNote("small_business", language, seller.country)}.`, WIDTH);
    }
    this.drawFooters();
  }

  private facts() {
    const { proposal, day, language, buyer } = this.printed;
    const { words } = this;
    const facts: [string, string | false][] = [
      [words.proposalNumber, proposal.number !== null && String(proposal.number)],
      [words.proposalDate, dayIn(language, day)],
      [words.validUntil, proposal.validUntil !== null && dayIn(language, proposal.validUntil)],
      [words.vatId, buyer.vatId],
    ];
    return facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  }

  /** What is charged once, and what comes again and again. They are never added up: nobody knows for how long. */
  private drawGroups() {
    const { items, proposal, language } = this.printed;
    const { words } = this;
    const hasTax = items.some(({ taxRate }) => taxRate > 0);
    const rhythms: (PaymentRhythm | null)[] = [null, ...paymentRhythms];
    const groups = rhythms.flatMap((rhythm) => {
      const inside = items.filter((item) => item.rhythm === rhythm);
      return inside.length ? [{ rhythm, inside }] : [];
    });
    const isPlain = groups.every(({ rhythm }) => rhythm === null);
    let start = 0;
    for (const { rhythm, inside } of groups) {
      if (!isPlain) {
        // Not alone at the end of a page.
        this.need(150);
        if (start) this.y -= 26;
        this.paragraph(words[rhythm ?? "once"], WIDTH, { size: 11.5, font: "bold" });
        this.y -= 6;
      }
      const printed = inside.map((item) => ({
        ...item,
        description: [
          item.description.trim(),
          item.maxQuantity !== null &&
            words.atMost.replace(
              "{n}",
              [numberIn(language, item.maxQuantity), item.unit].filter(Boolean).join(" "),
            ),
        ]
          .filter(Boolean)
          .join("\n"),
        net: Math.round(item.quantity * item.unitPrice),
      }));
      this.drawItems(printed, hasTax, start);
      const total = totalOfInvoice(inside, { taxCase: "standard", discount: proposal.discount });
      this.drawSums(total, { percent: proposal.discount, hasTax, title: words.gross });
      start += inside.length;
    }
  }

  private drawBlocks(blocks: readonly PlainBlock[], indent: number) {
    let count = 0;
    for (const [index, block] of blocks.entries()) {
      const isItem = /ListItem$/.test(block.type);
      count = block.type === "numberedListItem" ? count + 1 : 0;
      if (count === 1 && typeof block.props.start === "number") count = block.props.start;
      if (index && !(isItem && blocks[index - 1]?.type === block.type)) this.y -= 5;
      this.drawBlock(block, indent, count);
      const isInside = isItem || block.type === "callout";
      if (block.children.length)
        this.drawBlocks(block.children, Math.min(MAX_INDENT, indent + (isInside ? INDENT : 0)));
    }
  }

  private drawBlock(block: PlainBlock, indent: number, count: number) {
    const { type, props, content } = block;
    if (type === "divider") {
      this.need(12);
      this.y -= 8;
      this.line(this.y, LEFT + indent);
      return;
    }
    if (content && typeof content === "object" && "rows" in content) {
      const headRows = content.headerRows ?? 0;
      const count = Math.max(1, ...content.rows.map(({ cells }) => cells.length));
      for (const [index, { cells }] of content.rows.entries()) {
        const words = cells.map((cell) =>
          wordsOf(Array.isArray(cell) ? cell : cell.content, index < headRows),
        );
        const row = count > MAX_COLUMNS ? [words.flat()] : words;
        this.drawRow(row, indent, (WIDTH - indent) / (count > MAX_COLUMNS ? 1 : count));
      }
      return;
    }
    const inline = Array.isArray(content) ? content : wordsOnly(content);
    if (type === "heading") {
      const size = HEADINGS[Math.min(Number(props.level ?? 1), HEADINGS.length) - 1] ?? SIZE;
      this.need(size * 4);
      this.y -= 4;
      this.drawWords(wordsOf(inline, true), indent, { size });
      return;
    }
    const mark =
      type === "numberedListItem"
        ? `${count}.`
        : type === "checkListItem"
          ? props.checked
            ? "[x]"
            : "[ ]"
          : /ListItem$/.test(type)
            ? "•"
            : undefined;
    const isAside = type === "quote" || type === "codeBlock";
    this.drawWords(wordsOf(inline), indent + (mark || isAside ? INDENT : 0), {
      ...(mark && { mark }),
      isGrey: isAside,
    });
  }

  private widthOf = ({ text, isBold }: Word, size: number) =>
    this.fonts[isBold ? "bold" : "regular"].widthOfTextAtSize(this.clean(text), size);

  /** Words of both weights next to each other, broken into lines. */
  private linesOf(words: readonly Word[], width: number, size: number): Word[][] {
    const lines: Word[][] = [[]];
    let used = 0;
    const space = this.widthOf({ text: " ", isBold: false }, size);
    for (const word of words) {
      if (word.text === "\n") {
        lines.push([]);
        used = 0;
        continue;
      }
      const parts =
        this.widthOf(word, size) > width
          ? this.wrap(word.text, width, { size, font: word.isBold ? "bold" : "regular" })
          : [word.text];
      for (const text of parts) {
        const part = { ...word, text };
        const length = this.widthOf(part, size);
        if (used && used + space + length > width) {
          lines.push([]);
          used = 0;
        }
        lines.at(-1)?.push(part);
        used += (used ? space : 0) + length;
      }
    }
    return lines;
  }

  private drawLine(line: readonly Word[], from: number, size: number, isGrey = false) {
    let x = from;
    const space = this.widthOf({ text: " ", isBold: false }, size);
    for (const word of line) {
      this.text(word.text, x, this.y, {
        size,
        font: word.isBold ? "bold" : "regular",
        ...(isGrey && { color: GREY }),
      });
      x += this.widthOf(word, size) + space;
    }
  }

  private drawWords(
    words: readonly Word[],
    indent: number,
    { size = SIZE, mark, isGrey }: { size?: number; mark?: string; isGrey?: boolean } = {},
  ) {
    const height = size * 1.5;
    for (const [index, line] of this.linesOf(words, WIDTH - indent, size).entries()) {
      this.need(height);
      this.y -= height;
      if (mark && !index) this.text(mark, LEFT + indent - INDENT, this.y, { color: GREY });
      this.drawLine(line, LEFT + indent, size, isGrey);
    }
  }

  private drawRow(cells: readonly Word[][], indent: number, width: number) {
    const size = 8.5;
    const lines = cells.map((cell) => this.linesOf(cell, width - 8, size));
    const count = Math.max(1, ...lines.map((cell) => cell.length));
    for (let index = 0; index < count; index++) {
      this.need(13);
      this.y -= 13;
      for (const [column, cell] of lines.entries()) {
        this.drawLine(cell[index] ?? [], LEFT + indent + column * width, size);
      }
    }
    this.y -= 5;
    this.line(this.y, LEFT + indent);
  }
}

/** The empty line with which every text starts and ends. Files say nothing on paper. */
const isBlank = ({ type, content, children }: PlainBlock) =>
  /^(image|video|audio|file)$/.test(type) ||
  (type === "paragraph" &&
    !children.length &&
    (!content || (Array.isArray(content) && content.length === 0)));

const wordsOnly = (text: string | undefined): Inline[] =>
  text ? [{ type: "text", text, styles: {} }] : [];

/** Punctuation right after something bold stays with it only if there is no space, so whole words are kept together. */
function wordsOf(content: readonly Inline[], isBold = false): Word[] {
  const words: Word[] = [];
  let isOpen = false;
  const add = (text: string, isStrong: boolean) => {
    for (const [index, line] of text.split("\n").entries()) {
      if (index) {
        words.push({ text: "\n", isBold: false });
        isOpen = false;
      }
      const pieces = line.split(/[ \t]+/);
      for (const [at, piece] of pieces.entries()) {
        const last = words.at(-1);
        const goesOn = at === 0 && isOpen && last !== undefined;
        if (piece && goesOn) last.text += piece;
        else if (piece) words.push({ text: piece, isBold: isStrong });
        isOpen = piece !== "";
      }
    }
  };
  for (const part of content) {
    if (part.type === "text") add(part.text, isBold || part.styles.bold === true);
    else if (part.type === "mention") add(part.props.title, isBold);
    else for (const { text, styles } of part.content) add(text, isBold || styles.bold === true);
  }
  return words;
}
