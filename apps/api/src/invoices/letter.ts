import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import type { IssuedInvoice } from "@unite/contracts";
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
import { type Language, moneyIn, numberIn, wordsIn } from "./texts.js";
import { escapeXml } from "./xml.js";

const asset = (name: string) => readFile(new URL(`../../fonts/${name}`, import.meta.url));

export const MM = 72 / 25.4;
const [WIDTH, HEIGHT] = [210 * MM, 297 * MM];
/** As on a letter that goes into an envelope with a window: the address starts at 45 mm. */
export const [LEFT, RIGHT, WINDOW] = [25 * MM, WIDTH - 20 * MM, HEIGHT - 45 * MM];
const BOTTOM = 36 * MM;
export const INK = rgb(0.09, 0.09, 0.11);
export const GREY = rgb(0.42, 0.42, 0.46);
const LINE = rgb(0.86, 0.86, 0.88);
export const SIZE = 9.5;
const LEADING = 1.45;
/** Where the sums begin. */
export const SUMS = LEFT + 78 * MM;

type Weight = "regular" | "bold";
export interface Style {
  size?: number;
  font?: Weight;
  color?: typeof INK;
  align?: "left" | "right";
}

/** From whom, to whom, and how. */
export interface Parts extends Pick<IssuedInvoice, "seller" | "buyer" | "currency"> {
  language: Language;
}
export type PrintedItem = IssuedInvoice["items"][number];
export type Fonts = Record<Weight, PDFFont>;

interface Head {
  title: string;
  subtitle: string;
  facts: readonly [label: string, value: string][];
  /** At the top right, such as that it is a draft. */
  mark?: string | undefined;
}

export async function startDocument() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all([
    asset("Inter-Regular.ttf"),
    asset("Inter-SemiBold.ttf"),
  ]);
  // All of the font goes in: pdf-lib loses letters when it takes out what is not needed. The files have only the letters
  // of Europe, so that is still small.
  const fonts: Fonts = {
    regular: await doc.embedFont(regular),
    bold: await doc.embedFont(bold),
  };
  return { doc, fonts };
}

/** A letter to a customer that offers or charges something: what a proposal and an invoice have in common. */
export abstract class Letter {
  private readonly pages: PDFPage[] = [];
  protected y = 0;
  protected readonly words;
  private readonly known;

  constructor(
    private readonly doc: PDFDocument,
    protected readonly fonts: Fonts,
    protected readonly parts: Parts,
  ) {
    this.words = wordsIn(parts.language);
    this.known = new Set(fonts.regular.getCharacterSet());
  }

  abstract draw(): void;

  protected get page() {
    return this.pages.at(-1) as PDFPage;
  }

  protected addPage() {
    this.pages.push(this.doc.addPage([WIDTH, HEIGHT]));
    this.y = HEIGHT - 20 * MM;
  }

  /** Goes on with the next page if so much does not fit any more. */
  protected need(height: number, onNewPage?: () => void) {
    if (this.y - height >= BOTTOM) return;
    this.addPage();
    onNewPage?.();
  }

  /** What the font does not have would be missing without a word. */
  protected clean = (text: string) =>
    [...text.replaceAll("\t", " ")]
      .map((letter) => (this.known.has(letter.codePointAt(0) ?? 0) ? letter : "?"))
      .join("");

  protected text(text: string, x: number, y: number, style: Style = {}) {
    const { size = SIZE, font = "regular", color = INK, align } = style;
    const shown = this.clean(text);
    const from = align === "right" ? x - this.fonts[font].widthOfTextAtSize(shown, size) : x;
    if (shown) this.page.drawText(shown, { x: from, y, size, font: this.fonts[font], color });
  }

  protected line(y: number, from = LEFT, to = RIGHT, color = LINE) {
    this.page.drawLine({ start: { x: from, y }, end: { x: to, y }, thickness: 0.6, color });
  }

  /** Breaks a text into lines, also a word that is longer than one. */
  protected wrap(text: string, width: number, { size = SIZE, font = "regular" }: Style = {}) {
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
        // A single letter gets a line, however narrow it is, or this would never end.
        while (word.length > 1 && !fits(word)) {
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
  protected paragraph(text: string, width: number, style: Style = {}) {
    const height = (style.size ?? SIZE) * LEADING;
    for (const line of this.wrap(text, width, style)) {
      this.need(height);
      this.y -= height;
      this.text(line, LEFT, this.y, style);
    }
  }

  /** The own name, the address where an envelope has its window, what there is to know at a glance, and the title. */
  protected drawHead({ title, subtitle, facts, mark }: Head) {
    const { seller, buyer, language } = this.parts;
    const { words } = this;
    let y = HEIGHT - 24 * MM;
    for (const line of this.wrap(seller.name, RIGHT - LEFT, { size: 15, font: "bold" })) {
      this.text(line, LEFT, y, { size: 15, font: "bold" });
      y -= 18;
    }

    const sender = this.wrap(
      [seller.name, oneLine(seller.address)].filter(Boolean).join(" · "),
      85 * MM,
      { size: 7 },
    );
    this.text(sender[0] ?? "", LEFT, WINDOW - 2 * MM, { size: 7, color: GREY });
    y = WINDOW - 8 * MM;
    const to = [
      buyer.name,
      buyer.person && `${words.person} ${buyer.person}`,
      ...linesOf(buyer.address),
      buyer.country !== seller.country && countryName(buyer.country, language),
    ].filter((line) => typeof line === "string" && line !== "") as string[];
    for (const [index, given] of to.entries()) {
      for (const line of this.wrap(given, 80 * MM, { size: 10 })) {
        this.text(line, LEFT, y, { size: 10, font: index === 0 ? "bold" : "regular" });
        y -= 14;
      }
    }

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
    if (mark) {
      this.text(mark, RIGHT, HEIGHT - 24 * MM, {
        size: 15,
        font: "bold",
        color: GREY,
        align: "right",
      });
    }
    this.paragraph(title, RIGHT - LEFT, { size: 17, font: "bold" });
    this.y -= 3;
    this.paragraph(subtitle, RIGHT - LEFT, { size: 11 });
  }

  protected money = (cents: number) => moneyIn(this.parts.language, cents, this.parts.currency);

  /** `start` is how many were in the tables before. */
  protected drawItems(items: readonly PrintedItem[], hasTax: boolean, start = 0) {
    const { words } = this;
    const { language } = this.parts;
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
    for (const [index, item] of items.entries()) {
      const title = this.wrap(item.title, width, { font: "bold" });
      const details = item.description ? this.wrap(item.description, width, { size: 8.5 }) : [];
      this.need(title.length * 14 + Math.min(details.length, 2) * 12.5 + 14, head);
      this.y -= 16;
      const right = { align: "right" } as const;
      this.text(String(start + index + 1), LEFT, this.y, { color: GREY });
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

  /** One line of what it adds up to. */
  protected drawSum(label: string, value: string, isMain = false) {
    const style: Style = isMain ? { size: 11.5, font: "bold" } : {};
    this.need(isMain ? 24 : 16);
    this.y -= isMain ? 20 : 16;
    this.text(label, SUMS, this.y, isMain ? style : { color: GREY });
    this.text(value, RIGHT, this.y, { ...style, align: "right" });
  }

  /** From the items to the total. They belong together, so they do not start at the very end of a page. */
  protected drawSums(
    { discount, net, taxes, gross }: Pick<IssuedInvoice, "discount" | "net" | "taxes" | "gross">,
    { percent, hasTax, title }: { percent: number; hasTax: boolean; title: string },
  ) {
    const { words } = this;
    const { language } = this.parts;
    this.need(70 + taxes.length * 16);
    this.y -= 4;
    if (discount) {
      this.drawSum(words.sum, this.money(net + discount));
      this.drawSum(`${words.discount} ${numberIn(language, percent)} %`, this.money(-discount));
    }
    if (hasTax) {
      this.drawSum(words.net, this.money(net));
      for (const { rate, net: part, tax } of taxes) {
        const base = taxes.length > 1 ? ` ${words.on} ${this.money(part)}` : "";
        this.drawSum(`${words.tax} ${numberIn(language, rate)} %${base}`, this.money(tax));
      }
    }
    this.y -= 8;
    this.line(this.y, SUMS);
    this.drawSum(title, this.money(gross), true);
  }

  protected drawFooters() {
    const { seller } = this.parts;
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

interface About {
  title: string;
  author: string;
  language: Language;
  date: Date;
  /** The same for programs. */
  xml?: string;
}

/** Everything that makes it PDF/A-3, and a ZUGFeRD invoice if it is one already. */
export async function makeLasting(doc: PDFDocument, { title, author, language, date, xml }: About) {
  const { context, catalog } = doc;
  if (xml !== undefined) {
    await doc.attach(Buffer.from(xml), "factur-x.xml", {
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
  catalog.set(PDFName.of("Lang"), PDFString.of(language));

  const profile = context.stream(await asset("sRGB.icc"), { N: 3 });
  const intent = context.obj({
    Type: "OutputIntent",
    S: "GTS_PDFA1",
    OutputConditionIdentifier: PDFString.of("sRGB"),
    Info: PDFString.of("sRGB"),
    DestOutputProfile: context.register(profile),
  });
  catalog.set(PDFName.of("OutputIntents"), context.obj([context.register(intent)]));

  const metadata = context.stream(Buffer.from(metadataOf(title, author, date, xml !== undefined)), {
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
