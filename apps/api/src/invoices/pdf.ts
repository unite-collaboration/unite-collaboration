import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import {
  AFRelationship,
  PDFDocument,
  type PDFFont,
  PDFHexString,
  PDFName,
  type PDFPage,
  PDFString,
  rgb,
} from "pdf-lib";
import qrcode from "qrcode-generator";
import {
  dayIn,
  moneyIn,
  numberIn,
  type PrintedInvoice,
  taxNote,
  titleOf,
  wordsIn,
} from "./texts.js";
import { escapeXml, toXml } from "./xml.js";

const asset = (name: string) => readFile(new URL(`../../fonts/${name}`, import.meta.url));

const MM = 72 / 25.4;
const [WIDTH, HEIGHT] = [210 * MM, 297 * MM];
/** As on a letter that goes into an envelope with a window: the address starts at 45 mm. */
const [LEFT, RIGHT, WINDOW] = [25 * MM, WIDTH - 20 * MM, HEIGHT - 45 * MM];
const BOTTOM = 36 * MM;
const INK = rgb(0.09, 0.09, 0.11);
const GREY = rgb(0.42, 0.42, 0.46);
const LINE = rgb(0.86, 0.86, 0.88);
const SIZE = 9.5;
const LEADING = 1.45;

type Weight = "regular" | "bold";
interface Style {
  size?: number;
  font?: Weight;
  color?: typeof INK;
  align?: "left" | "right";
}

/**
 * Draws an invoice as PDF/A-3, which can be kept for as long as the law wants it, with the same invoice for programs
 * inside. A draft has nothing inside and says what it is.
 */
export async function toPdf(printed: PrintedInvoice): Promise<Uint8Array> {
  const { invoice } = printed;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all([
    asset("Inter-Regular.ttf"),
    asset("Inter-SemiBold.ttf"),
  ]);
  // All of the font goes in: pdf-lib loses letters when it takes out what is not needed. The files have only the letters
  // of Europe, so that is still small.
  const fonts = {
    regular: await doc.embedFont(regular),
    bold: await doc.embedFont(bold),
  };
  new Drawing(doc, fonts, printed).draw();
  const issuedAt = new Date(
    `${invoice.issuedOn ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`,
  );
  await makeLasting(doc, printed, issuedAt);
  // Old readers and the checks for archives both know this form.
  return doc.save({ useObjectStreams: false });
}

class Drawing {
  private readonly pages: PDFPage[] = [];
  private y = 0;
  private readonly words;
  private readonly known;

  constructor(
    private readonly doc: PDFDocument,
    private readonly fonts: Record<Weight, PDFFont>,
    private readonly printed: PrintedInvoice,
  ) {
    this.words = wordsIn(printed.invoice.language);
    this.known = new Set(fonts.regular.getCharacterSet());
  }

  draw() {
    this.addPage();
    this.drawHead();
    this.drawItems();
    this.drawTotals();
    this.drawEnd();
    this.drawFooters();
  }

  private get page() {
    return this.pages.at(-1) as PDFPage;
  }

  private addPage() {
    this.pages.push(this.doc.addPage([WIDTH, HEIGHT]));
    this.y = HEIGHT - 20 * MM;
  }

  /** Goes on with the next page if so much does not fit any more. */
  private need(height: number, onNewPage?: () => void) {
    if (this.y - height >= BOTTOM) return;
    this.addPage();
    onNewPage?.();
  }

  /** What the font does not have would be missing without a word. */
  private clean = (text: string) =>
    [...text.replaceAll("\t", " ")]
      .map((letter) => (this.known.has(letter.codePointAt(0) ?? 0) ? letter : "?"))
      .join("");

  private text(text: string, x: number, y: number, style: Style = {}) {
    const { size = SIZE, font = "regular", color = INK, align } = style;
    const shown = this.clean(text);
    const from = align === "right" ? x - this.fonts[font].widthOfTextAtSize(shown, size) : x;
    if (shown) this.page.drawText(shown, { x: from, y, size, font: this.fonts[font], color });
  }

  private line(y: number, from = LEFT, to = RIGHT, color = LINE) {
    this.page.drawLine({ start: { x: from, y }, end: { x: to, y }, thickness: 0.6, color });
  }

  /** Breaks a text into lines, also a word that is longer than one. */
  private wrap(text: string, width: number, { size = SIZE, font = "regular" }: Style = {}) {
    // No letter is so narrow that this many fit.
    const most = width / (size / 10);
    const fits = (part: string) =>
      part.length <= most && this.fonts[font].widthOfTextAtSize(this.clean(part), size) <= width;
    return text.split(/\r?\n/).flatMap((paragraph) => {
      const lines: string[] = [];
      let line = "";
      for (let word of paragraph.split(/ +/)) {
        if (fits(line ? `${line} ${word}` : word)) {
          line = line ? `${line} ${word}` : word;
          continue;
        }
        if (line) lines.push(line);
        while (!fits(word)) {
          // Looks at no more than twice as much as fits, however long the word is.
          let [end, tooMuch] = [1, 2];
          while (fits(word.slice(0, tooMuch))) [end, tooMuch] = [tooMuch, tooMuch * 2];
          while (tooMuch - end > 1) {
            const middle = Math.floor((end + tooMuch) / 2);
            if (fits(word.slice(0, middle))) end = middle;
            else tooMuch = middle;
          }
          lines.push(word.slice(0, end));
          word = word.slice(end);
        }
        line = word;
      }
      return [...lines, line];
    });
  }

  /** A text of any length, over as many pages as it takes. */
  private paragraph(text: string, width: number, style: Style = {}) {
    const height = (style.size ?? SIZE) * LEADING;
    for (const line of this.wrap(text, width, style)) {
      this.need(height);
      this.y -= height;
      this.text(line, LEFT, this.y, style);
    }
  }

  private drawHead() {
    const { invoice, content } = this.printed;
    const { seller, buyer } = content;
    const { words } = this;
    let y = HEIGHT - 24 * MM;
    for (const line of this.wrap(seller.name, RIGHT - LEFT, { size: 15, font: "bold" })) {
      this.text(line, LEFT, y, { size: 15, font: "bold" });
      y -= 18;
    }

    const sender = this.wrap(`${seller.name} · ${oneLine(seller.address)}`, 85 * MM, { size: 7 });
    this.text(sender[0] ?? "", LEFT, WINDOW - 2 * MM, { size: 7, color: GREY });
    y = WINDOW - 8 * MM;
    const to = [
      buyer.name,
      buyer.person && `${words.person} ${buyer.person}`,
      ...linesOf(buyer.address),
      buyer.country !== seller.country && countryName(buyer.country, invoice.language),
    ].filter((line) => typeof line === "string" && line !== "") as string[];
    for (const [index, given] of to.entries()) {
      for (const line of this.wrap(given, 80 * MM, { size: 10 })) {
        this.text(line, LEFT, y, { size: 10, font: index === 0 ? "bold" : "regular" });
        y -= 14;
      }
    }

    const facts = this.facts();
    const start = LEFT + 95 * MM;
    let right = WINDOW - 2 * MM;
    for (const [label, value] of facts) {
      const lines = this.wrap(value, 47 * MM);
      this.text(label, start, right, { size: 8.5, color: GREY });
      for (const line of lines) {
        this.text(line, RIGHT, right, { align: "right" });
        right -= 14;
      }
      right -= 1;
    }

    this.y = Math.min(y, right, HEIGHT - 92 * MM) - 8;
    if (!invoice.number) {
      this.text(words.draft, RIGHT, HEIGHT - 24 * MM, {
        size: 15,
        font: "bold",
        color: GREY,
        align: "right",
      });
    }
    this.paragraph(titleOf(this.printed), RIGHT - LEFT, { size: 17, font: "bold" });
    this.y -= 3;
    this.paragraph(invoice.title, RIGHT - LEFT, { size: 11 });
    if (invoice.text) {
      this.y -= 8;
      this.paragraph(invoice.text, RIGHT - LEFT);
    }
    this.y -= 22;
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

  private money = (cents: number) =>
    moneyIn(this.printed.invoice.language, cents, this.printed.content.currency);

  private drawItems() {
    const { invoice, content } = this.printed;
    const { words } = this;
    const { language } = invoice;
    const hasTax = invoice.taxCase === "standard";
    // Where each column ends. Only the description grows.
    const [amount, tax] = [RIGHT, RIGHT - 28 * MM];
    const price = hasTax ? tax - 14 * MM : tax;
    const quantity = price - 27 * MM;
    const from = LEFT + 9 * MM;
    const width = quantity - 24 * MM - from;
    const head = () => {
      const style = { size: 8, color: GREY } as const;
      const right = { ...style, align: "right" } as const;
      this.y -= 10;
      this.text(words.position, LEFT, this.y, style);
      this.text(words.description, from, this.y, style);
      this.text(words.quantity, quantity, this.y, right);
      this.text(words.price, price, this.y, right);
      if (hasTax) this.text(words.taxRate, tax, this.y, right);
      this.text(words.amount, amount, this.y, right);
      this.y -= 7;
      this.line(this.y);
    };
    head();
    for (const [index, item] of content.items.entries()) {
      const title = this.wrap(item.title, width, { font: "bold" });
      const details = item.description ? this.wrap(item.description, width, { size: 8.5 }) : [];
      this.need(title.length * 14 + Math.min(details.length, 2) * 12.5 + 14, head);
      this.y -= 16;
      const right = { align: "right" } as const;
      this.text(String(index + 1), LEFT, this.y, { color: GREY });
      this.text(
        [numberIn(language, item.quantity), item.unit].filter(Boolean).join(" "),
        quantity,
        this.y,
        right,
      );
      this.text(this.money(item.unitPrice), price, this.y, right);
      if (hasTax) this.text(`${numberIn(language, item.taxRate)} %`, tax, this.y, right);
      this.text(this.money(item.net), amount, this.y, right);
      for (const [line, part] of title.entries()) {
        if (line) this.y -= 14;
        this.text(part, from, this.y, { font: "bold" });
      }
      for (const part of details) {
        this.need(12.5, head);
        this.y -= 12.5;
        this.text(part, from, this.y, { size: 8.5, color: GREY });
      }
      this.y -= 9;
      this.line(this.y);
    }
  }

  private drawTotals() {
    const { invoice, content } = this.printed;
    const { words } = this;
    const { language } = invoice;
    const start = LEFT + 78 * MM;
    const row = (label: string, value: string, isMain = false) => {
      const style: Style = isMain ? { size: 11.5, font: "bold" } : {};
      this.need(isMain ? 24 : 16);
      this.y -= isMain ? 20 : 16;
      this.text(label, start, this.y, isMain ? style : { color: GREY });
      this.text(value, RIGHT, this.y, { ...style, align: "right" });
    };
    // They belong together, so they do not start at the very end of a page.
    this.need(70 + content.taxes.length * 16);
    this.y -= 4;
    if (content.discount) {
      row(words.sum, this.money(content.net + content.discount));
      row(
        `${words.discount} ${numberIn(language, invoice.discount)} %`,
        this.money(-content.discount),
      );
    }
    if (invoice.taxCase === "standard") {
      row(words.net, this.money(content.net));
      for (const { rate, net, tax } of content.taxes) {
        const base = content.taxes.length > 1 ? ` ${words.on} ${this.money(net)}` : "";
        row(`${words.tax} ${numberIn(language, rate)} %${base}`, this.money(tax));
      }
    }
    this.y -= 8;
    this.line(this.y, start);
    row(words.gross, this.money(content.gross), true);
    if (!content.advances.length) return;
    this.y -= 2;
    for (const { number, issuedOn, taxes, gross } of content.advances) {
      row(
        `${words.advanceOf} ${number} ${words.of} ${dayIn(language, issuedOn)}`,
        this.money(-gross),
      );
      // The law wants the tax of what was charged before to be deducted as well.
      for (const { rate, tax } of taxes.filter(({ tax }) => tax)) {
        row(`   ${words.included} ${numberIn(language, rate)} %`, this.money(-tax));
      }
    }
    this.y -= 8;
    this.line(this.y, start);
    row(words.payable, this.money(content.payable), true);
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

  private drawFooters() {
    const { seller } = this.printed.content;
    const { words } = this;
    const columns = [
      [seller.name, ...linesOf(seller.address)],
      [
        seller.registerNumber &&
          [seller.registerNumber, seller.registerCourt].filter(Boolean).join(", "),
        seller.vatId && `UID ${seller.vatId}`,
        seller.taxNumber && `${words.taxNumber} ${seller.taxNumber}`,
      ],
      [seller.email, seller.phone, seller.website],
    ].map((lines) => lines.filter(Boolean));
    const width = (RIGHT - LEFT) / 3;
    const style = { size: 7.5, color: GREY } as const;
    for (const [index, page] of this.pages.entries()) {
      page.drawLine({
        start: { x: LEFT, y: BOTTOM - 6 * MM },
        end: { x: RIGHT, y: BOTTOM - 6 * MM },
        thickness: 0.6,
        color: LINE,
      });
      const write = (text: string, x: number, y: number) =>
        page.drawText(this.clean(text), { x, y, ...style, font: this.fonts.regular });
      for (const [column, lines] of columns.entries()) {
        const wrapped = lines.flatMap((line) => this.wrap(line, width - 8, style));
        for (const [line, text] of wrapped.slice(0, 5).entries()) {
          if (text) write(text, LEFT + column * width, BOTTOM - 10 * MM - line * 10);
        }
      }
      if (this.pages.length < 2) continue;
      const number = words.page
        .replace("{page}", String(index + 1))
        .replace("{pages}", String(this.pages.length));
      const length = this.fonts.regular.widthOfTextAtSize(number, 7.5);
      write(number, RIGHT - length, 8 * MM);
    }
  }
}

const linesOf = (address: string) =>
  address
    .split(/\r?\n|,\s*/)
    .map((line) => line.trim())
    .filter(Boolean);
const oneLine = (address: string) => linesOf(address).join(", ");
const countryName = (country: string, language: "de" | "en") =>
  (new Intl.DisplayNames(language, { type: "region" }).of(country) ?? country).toUpperCase();

/** Everything that makes it PDF/A-3, and a ZUGFeRD invoice if it is one already. */
async function makeLasting(doc: PDFDocument, printed: PrintedInvoice, date: Date) {
  const { context, catalog } = doc;
  const title = titleOf(printed);
  const author = printed.content.seller.name;
  const isIssued = printed.invoice.number !== null;
  if (isIssued) {
    await doc.attach(Buffer.from(toXml(printed)), "factur-x.xml", {
      mimeType: "text/xml",
      description: "Factur-X/ZUGFeRD",
      creationDate: date,
      modificationDate: date,
      afRelationship: AFRelationship.Alternative,
    });
  }
  doc.setTitle(title);
  doc.setAuthor(author);
  doc.setCreator("unite");
  doc.setProducer("unite");
  doc.setCreationDate(date);
  doc.setModificationDate(date);
  catalog.set(PDFName.of("Lang"), PDFString.of(printed.invoice.language));

  const profile = context.stream(await asset("sRGB.icc"), { N: 3 });
  const intent = context.obj({
    Type: "OutputIntent",
    S: "GTS_PDFA1",
    OutputConditionIdentifier: PDFString.of("sRGB"),
    Info: PDFString.of("sRGB"),
    DestOutputProfile: context.register(profile),
  });
  catalog.set(PDFName.of("OutputIntents"), context.obj([context.register(intent)]));

  const metadata = context.stream(Buffer.from(metadataOf(title, author, date, isIssued)), {
    Type: "Metadata",
    Subtype: "XML",
  });
  catalog.set(PDFName.of("Metadata"), context.register(metadata));
  const id = createHash("md5").update(`${title}${author}`).digest("hex");
  context.trailerInfo.ID = context.obj([PDFHexString.of(id), PDFHexString.of(id)]);
}

function metadataOf(title: string, author: string, date: Date, isInvoice: boolean) {
  const moment = date.toISOString().replace(/\.\d+Z$/, "Z");
  const fields = [
    ["DocumentFileName", "The name of the embedded XML document"],
    ["DocumentType", "The type of the hybrid document"],
    ["Version", "The version of the standard"],
    ["ConformanceLevel", "The conformance level of the embedded XML document"],
  ];
  const properties = fields.map(
    ([name, description]) => `<rdf:li rdf:parseType="Resource">
<pdfaProperty:name>${name}</pdfaProperty:name>
<pdfaProperty:valueType>Text</pdfaProperty:valueType>
<pdfaProperty:category>external</pdfaProperty:category>
<pdfaProperty:description>${description}</pdfaProperty:description>
</rdf:li>`,
  );
  const invoice = `<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
<fx:DocumentType>INVOICE</fx:DocumentType>
<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
<fx:Version>1.0</fx:Version>
<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
<pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
<pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property><rdf:Seq>
${properties.join("\n")}
</rdf:Seq></pdfaSchema:property>
</rdf:li></rdf:Bag></pdfaExtension:schemas>
</rdf:Description>`;
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
<pdfaid:part>3</pdfaid:part>
<pdfaid:conformance>B</pdfaid:conformance>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>${escapeXml(author)}</rdf:li></rdf:Seq></dc:creator>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
<xmp:CreatorTool>unite</xmp:CreatorTool>
<xmp:CreateDate>${moment}</xmp:CreateDate>
<xmp:ModifyDate>${moment}</xmp:ModifyDate>
<pdf:Producer>unite</pdf:Producer>
</rdf:Description>
${isInvoice ? invoice : ""}
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
}
