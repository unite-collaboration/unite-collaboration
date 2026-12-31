import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  AFRelationship,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
} from "pdf-lib";

export interface About {
  title: string;
  author: string;
  language: "de" | "en";
  date: Date;
  /** The same invoice for programs. */
  xml?: string;
}

/** Makes it PDF/A-3, which can be read for as long as the law wants it, and an electronic invoice if there is an `xml`. */
export async function toLasting(pdf: Uint8Array, about: About): Promise<Buffer> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  for (const page of doc.getPages()) {
    // Links have to say that they are printed as well.
    const annotations = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    for (let index = 0; index < (annotations?.size() ?? 0); index++)
      annotations?.lookupMaybe(index, PDFDict)?.set(PDFName.of("F"), PDFNumber.of(4));
  }
  await makeLasting(doc, about);
  // Old readers and the checks for archives both know this form.
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function makeLasting(doc: PDFDocument, { title, author, language, date, xml }: About) {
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

  const profile = context.stream(await readFile(new URL("../../fonts/sRGB.icc", import.meta.url)), {
    N: 3,
  });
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

const escapeXml = (text: string) =>
  text.replace(/[<>&"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
