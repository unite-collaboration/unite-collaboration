import { Injectable } from "@nestjs/common";
import {
  type Actor,
  advancesFor,
  buyerOf,
  comparePositions,
  contentOfInvoice,
  dueDayOf,
  type Entity,
  type EntityDataByType,
  type EntityType,
  SETTINGS_ID,
  settingsDefaults,
} from "@unite/contracts";
import { eq } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { invoicePdf } from "../database/schema.js";
import { EntitiesService } from "../sync/entities.service.js";
import { dayOf } from "../sync/invoices.js";
import { toPdf } from "./pdf.js";
import { titleOf } from "./texts.js";

export interface InvoiceFile {
  name: string;
  content: Buffer;
}

/** Makes the PDF of an invoice, and keeps that of an issued one the way it was. */
@Injectable()
export class InvoicesService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly entities: EntitiesService,
  ) {}

  async pdf(reader: Actor, id: string): Promise<InvoiceFile | undefined> {
    const found = await this.entities.get(reader, id);
    if (found?.type !== "invoice") return undefined;
    const invoice = found.data as EntityDataByType["invoice"];
    if (!invoice.issued) return this.draft(reader, id, invoice);
    const printed = { invoice, content: invoice.issued };
    const name = `${titleOf(printed)}.pdf`;
    const read = () => this.db.select().from(invoicePdf).where(eq(invoicePdf.invoiceId, id));
    const [kept] = await read();
    if (kept) return { name, content: kept.content };
    const content = Buffer.from(await toPdf(printed));
    await this.db.insert(invoicePdf).values({ invoiceId: id, content }).onConflictDoNothing();
    // If two people asked at once, both get the same one.
    const [first] = await read();
    return { name, content: first?.content ?? content };
  }

  /** The way it would look today. */
  private async draft(reader: Actor, id: string, given: EntityDataByType["invoice"]) {
    const read = async <T extends EntityType>(to: string | null) =>
      to ? ((await this.entities.get(reader, to)) as Entity<T> | undefined)?.data : undefined;
    const [items, advances, settings, company, contact] = await Promise.all([
      this.entities.linkedTo(reader, "line_item", id) as Promise<Entity<"line_item">[]>,
      this.entities.linkedTo(reader, "invoice", id) as Promise<Entity<"invoice">[]>,
      read<"settings">(SETTINGS_ID),
      read<"company">(given.companyId),
      read<"contact">(given.contactId),
    ]);
    const today = dayOf(new Date());
    const invoice = { ...given, issuedOn: today, dueOn: dueDayOf(given, today) };
    const content = contentOfInvoice({
      invoice,
      items: items.sort(comparePositions).map(({ data }) => data),
      settings: settings ?? settingsDefaults,
      buyer: buyerOf(company, contact),
      advances: advancesFor(id, advances),
    });
    const printed = { invoice, content };
    const name = `${titleOf(printed)} ${[...given.title].slice(0, 80).join("")}.pdf`;
    return { name, content: Buffer.from(await toPdf(printed)) };
  }
}
