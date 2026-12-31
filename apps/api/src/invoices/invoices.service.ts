import { Injectable } from "@nestjs/common";
import type { Actor, AssetProblem } from "@unite/contracts";
import { and, eq, isNull } from "drizzle-orm";
import { AssetsService, fileName, languageOf } from "../assets/assets.service.js";
import { missingOn } from "../assets/content.js";
import { ContextService } from "../assets/context.service.js";
import { LibraryService } from "../assets/library.service.js";
import type { Look } from "../assets/look.js";
import { PrintedService } from "../assets/printed.service.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { invoicePdf } from "../database/schema.js";
import { lookOf } from "../sync/assets.js";
import { type PrintedInvoice, titleOf } from "./texts.js";
import { toXml } from "./xml.js";

export interface InvoiceFile {
  name: string;
  content: Buffer;
  /** What is wrong with the own template. The customer gets the one that unite comes with instead. */
  problems: AssetProblem[];
  /** The way it looks with the own template, if there is something wrong with it. */
  attempt?: Buffer | undefined;
}

/** Makes the PDF of an invoice, and keeps that of an issued one the way it was. */
@Injectable()
export class InvoicesService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly printed: PrintedService,
    private readonly contexts: ContextService,
    private readonly assets: AssetsService,
    private readonly library: LibraryService,
  ) {}

  async pdf(reader: Actor, id: string): Promise<InvoiceFile | undefined> {
    const printed = await this.printed.invoice(reader, id);
    if (!printed) return undefined;
    const title = titleOf(printed);
    if (!printed.invoice.issued) {
      const look = await this.db.transaction((tx) => lookOf(tx, "invoice", id));
      const name = fileName(`${title} ${[...printed.invoice.title].slice(0, 80).join("")}`);
      return { name, ...(await this.draw(reader, id, printed, look)) };
    }
    const name = fileName(title);
    const read = () => this.db.select().from(invoicePdf).where(eq(invoicePdf.invoiceId, id));
    const [kept] = await read();
    if (kept?.content) return { name, content: kept.content, problems: [] };
    const { content } = await this.draw(reader, id, printed, kept?.look ?? undefined);
    // Those from before there were templates have no row yet.
    await this.db.insert(invoicePdf).values({ invoiceId: id }).onConflictDoNothing();
    await this.db
      .update(invoicePdf)
      .set({ content })
      .where(and(eq(invoicePdf.invoiceId, id), isNull(invoicePdf.content)));
    // If two people asked at once, both get the same one.
    const [first] = await read();
    return { name, content: first?.content ?? content, problems: [] };
  }

  /** An invoice has to be right whatever somebody has uploaded, so what does not fit is drawn with the template of unite. */
  private async draw(reader: Actor, id: string, printed: PrintedInvoice, look: Look | undefined) {
    const { invoice } = printed;
    const options = {
      date: invoice.issuedOn ?? undefined,
      // A draft is no invoice, and must not be booked as one.
      ...(invoice.number && { xml: toXml(printed) }),
    };
    const own = look && (await this.drawWith(reader, id, printed, look, options));
    if (own?.content && !own.problems.length) return { content: own.content, problems: [] };
    const safe = await this.library.builtIn("plain/invoice");
    const { content, problems } = await this.drawWith(reader, id, printed, safe, options);
    if (!content) throw new Error(`Invoice ${id} cannot be drawn: ${JSON.stringify(problems)}`);
    return {
      content,
      problems: own?.problems ?? problems.filter(({ code }) => code !== "missing_facts"),
      ...(own?.content && { attempt: own.content }),
    };
  }

  private async drawWith(
    reader: Actor,
    id: string,
    printed: PrintedInvoice,
    look: Look,
    options: { date?: string | undefined; xml?: string },
  ) {
    const context = await this.contexts.ofInvoice(reader, id, printed, languageOf(look.config));
    const { date, xml } = options;
    const drawn = await this.assets.drawWith(look, context, titleOf(printed), {
      ...(date && { date }),
      xml,
    });
    const missing = drawn.content
      ? missingOn(
          { ...printed, invoice: { ...printed.invoice, language: context.language } },
          drawn.words,
        )
      : [];
    if (missing.length)
      drawn.problems.push({
        path: [],
        message: `The law wants this on an invoice, but it is not on the pages: ${missing.join(", ")}`,
        code: "missing_facts",
        values: { facts: missing.join(", ") },
      });
    return drawn;
  }
}
