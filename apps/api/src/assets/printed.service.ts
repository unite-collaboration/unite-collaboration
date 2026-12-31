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
import { and, eq } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { proposalVersion } from "../database/schema.js";
import { DocumentsService } from "../documents/documents.service.js";
import type { PrintedInvoice } from "../invoices/texts.js";
import { EntitiesService } from "../sync/entities.service.js";
import { dayOf } from "../sync/invoices.js";
import type { PrintedProposal } from "../sync/printed-proposal.js";
import { contentOfProposal } from "../sync/proposals.js";

/** Everything an invoice or a proposal says: the way it was issued or sent, or the way it would be today. */
@Injectable()
export class PrintedService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
  ) {}

  async invoice(reader: Actor, id: string): Promise<PrintedInvoice | undefined> {
    const found = await this.entities.get(reader, id);
    if (found?.type !== "invoice") return undefined;
    const invoice = found.data as EntityDataByType["invoice"];
    return invoice.issued ? { invoice, content: invoice.issued } : this.draft(reader, id, invoice);
  }

  /** The way it would look today. */
  private async draft(
    reader: Actor,
    id: string,
    given: EntityDataByType["invoice"],
  ): Promise<PrintedInvoice> {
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
    return { invoice, content };
  }

  /** With a `sequence`, one of the versions that were sent. */
  async proposal(
    reader: Actor,
    id: string,
    sequence?: number,
  ): Promise<PrintedProposal | undefined> {
    const found = await this.entities.get(reader, id);
    if (found?.type !== "proposal") return undefined;
    if (sequence) {
      const [row] = await this.db
        .select()
        .from(proposalVersion)
        .where(and(eq(proposalVersion.proposalId, id), eq(proposalVersion.sequence, sequence)));
      return row?.content;
    }
    const data = found.data as EntityDataByType["proposal"];
    const content = await this.db.transaction((tx) => contentOfProposal(tx, id, data));
    // With the titles that the records it mentions have today.
    return { ...content, text: await this.documents.blocksOf("proposal", id) };
  }
}
