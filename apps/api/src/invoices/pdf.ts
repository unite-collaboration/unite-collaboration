import type { PDFDocument } from "pdf-lib";
import qrcode from "qrcode-generator";
import {
  type Fonts,
  GREY,
  INK,
  LEFT,
  Letter,
  MM,
  makeLasting,
  RIGHT,
  SUMS,
  startDocument,
} from "./letter.js";
import { dayIn, numberIn, type PrintedInvoice, taxNote, titleOf } from "./texts.js";
import { toXml } from "./xml.js";

/**
 * Draws an invoice as PDF/A-3, which can be kept for as long as the law wants it, with the same invoice for programs
 * inside. A draft has nothing inside and says what it is.
 */
export async function toPdf(printed: PrintedInvoice): Promise<Uint8Array> {
  const { invoice, content } = printed;
  const { doc, fonts } = await startDocument();
  new InvoiceLetter(doc, fonts, printed).draw();
  await makeLasting(doc, {
    title: titleOf(printed),
    author: content.seller.name,
    language: invoice.language,
    date: new Date(`${invoice.issuedOn ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`),
    ...(invoice.number !== null && { xml: toXml(printed) }),
  });
  // Old readers and the checks for archives both know this form.
  return doc.save({ useObjectStreams: false });
}

class InvoiceLetter extends Letter {
  constructor(
    doc: PDFDocument,
    fonts: Fonts,
    private readonly printed: PrintedInvoice,
  ) {
    super(doc, fonts, { ...printed.content, language: printed.invoice.language });
  }

  draw() {
    const { invoice, content } = this.printed;
    this.addPage();
    this.drawHead({
      title: titleOf(this.printed),
      subtitle: invoice.title,
      facts: this.facts(),
      mark: invoice.number ? undefined : this.words.draft,
    });
    if (invoice.text) {
      this.y -= 8;
      this.paragraph(invoice.text, RIGHT - LEFT);
    }
    this.y -= 22;
    this.drawItems(content.items, invoice.taxCase === "standard");
    this.drawTotals();
    this.drawEnd();
    this.drawFooters();
  }

  private facts(): [string, string][] {
    const { invoice, content } = this.printed;
    const { words } = this;
    const { servedFrom, servedUntil, language } = invoice;
    const day = (value: string) => dayIn(language, value);
    const isPeriod = servedUntil && servedUntil !== servedFrom;
    const { cancels } = content;
    const facts: [string, string | null | undefined | false][] = [
      [words.number, invoice.number ?? "–"],
      [words.date, invoice.issuedOn && day(invoice.issuedOn)],
      [
        isPeriod ? words.period : words.served,
        servedFrom && (isPeriod ? `${day(servedFrom)} – ${day(servedUntil)}` : day(servedFrom)),
      ],
      [words.due, invoice.kind !== "cancellation" && invoice.dueOn && day(invoice.dueOn)],
      [words.cancels, cancels && `${cancels.number} ${words.of} ${day(cancels.issuedOn)}`],
      [words.reference, invoice.reference],
      [words.vatId, content.buyer.vatId],
    ];
    return facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  }

  private drawTotals() {
    const { invoice, content } = this.printed;
    const { words } = this;
    const { language } = invoice;
    this.drawSums(content, {
      percent: invoice.discount,
      hasTax: invoice.taxCase === "standard",
      title: words.gross,
    });
    if (!content.advances.length) return;
    this.y -= 2;
    for (const { number, issuedOn, taxes, gross } of content.advances) {
      this.drawSum(
        `${words.advanceOf} ${number} ${words.of} ${dayIn(language, issuedOn)}`,
        this.money(-gross),
      );
      // The law wants the tax of what was charged before to be deducted as well.
      for (const { rate, tax } of taxes.filter(({ tax }) => tax)) {
        this.drawSum(`   ${words.included} ${numberIn(language, rate)} %`, this.money(-tax));
      }
    }
    this.y -= 8;
    this.line(this.y, SUMS);
    this.drawSum(words.payable, this.money(content.payable), true);
  }

  private drawEnd() {
    const { invoice, content } = this.printed;
    const { words } = this;
    const { seller } = content;
    const note = taxNote(invoice.taxCase, invoice.language, seller.country);
    this.y -= 14;
    if (note) this.paragraph(`${note}.`, RIGHT - LEFT);
    if (content.payable > 0 && seller.iban) {
      this.need(96);
      this.y -= 14;
      const top = this.y;
      const size = 25 * MM;
      if (invoice.number) this.drawCode(RIGHT - size, top - size, size);
      const width = RIGHT - LEFT - size - 12 * MM;
      if (invoice.dueOn) {
        this.paragraph(words.pay.replace("{date}", dayIn(invoice.language, invoice.dueOn)), width);
        this.y -= 6;
      }
      const rows = [
        [words.account, seller.iban.replace(/(.{4})(?=.)/g, "$1 ")],
        ["BIC", seller.bic],
        [words.purpose, invoice.number ?? ""],
      ];
      for (const [label = "", value] of rows) {
        if (!value) continue;
        this.y -= 14;
        this.text(label, LEFT, this.y, { color: GREY });
        this.text(value, LEFT + 34 * MM, this.y, { font: "bold" });
      }
      this.y = Math.min(this.y, top - size);
      if (invoice.number) {
        this.y -= 9;
        this.text(words.scan, RIGHT, this.y, { size: 6.5, color: GREY, align: "right" });
      }
    }
    if (content.footer) {
      this.y -= 12;
      this.paragraph(content.footer, RIGHT - LEFT);
    }
  }

  /** What the apps of banks read, so that nobody has to type (EPC069-12). */
  private drawCode(x: number, y: number, size: number) {
    const { invoice, content } = this.printed;
    const { name, iban, bic } = content.seller;
    const amount = `EUR${(content.payable / 100).toFixed(2)}`;
    const lines = ["BCD", "002", "1", "SCT", bic, name.slice(0, 70), iban, amount];
    const code = qrcode(0, "M");
    // One letter per byte, as the library wants it.
    const text = [...lines, "", "", invoice.number ?? ""].join("\n");
    code.addData(Buffer.from(text, "utf8").toString("latin1"), "Byte");
    code.make();
    const count = code.getModuleCount();
    const unit = size / count;
    for (let row = 0; row < count; row++) {
      for (let column = 0; column < count; column++) {
        if (!code.isDark(row, column)) continue;
        // A little larger than needed, so that no thin white lines appear in between.
        this.page.drawRectangle({
          x: x + column * unit,
          y: y + size - (row + 1) * unit,
          width: unit + 0.05,
          height: unit + 0.05,
          color: INK,
        });
      }
    }
  }
}
