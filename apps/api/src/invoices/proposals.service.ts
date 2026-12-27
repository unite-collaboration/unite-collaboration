import { Injectable } from "@nestjs/common";
import type { Actor, EntityDataByType, SentVersion } from "@unite/contracts";
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { proposalVersion } from "../database/schema.js";
import { DocumentsService } from "../documents/documents.service.js";
import { EntitiesService } from "../sync/entities.service.js";
import { contentOfProposal } from "../sync/proposals.js";
import type { InvoiceFile } from "./invoices.service.js";
import { type PrintedProposal, titleOfProposal, toProposalPdf } from "./proposal-pdf.js";

/** Makes the PDF of a proposal: the way it is right now, or the way a version of it was sent. */
@Injectable()
export class ProposalsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
  ) {}

  async pdf(reader: Actor, id: string, sequence?: number): Promise<InvoiceFile | undefined> {
    const data = await this.find(reader, id);
    const printed = data && (await (sequence ? this.sent(id, sequence) : this.now(id, data)));
    if (!printed) return undefined;
    const title = [...printed.proposal.title].slice(0, 80).join("");
    const name = `${titleOfProposal(printed)} ${title}.pdf`;
    return { name, content: Buffer.from(await toProposalPdf(printed)) };
  }

  /** What the customer has got so far, the first one first. */
  async versions(reader: Actor, id: string): Promise<SentVersion[] | undefined> {
    if (!(await this.find(reader, id))) return undefined;
    const rows = await this.db
      .select()
      .from(proposalVersion)
      .where(eq(proposalVersion.proposalId, id))
      .orderBy(asc(proposalVersion.sequence));
    return rows.map(({ sequence, content }) => ({
      sequence,
      version: content.proposal.version,
      on: content.day,
    }));
  }

  private async find(reader: Actor, id: string) {
    const found = await this.entities.get(reader, id);
    return found?.type === "proposal" ? (found.data as EntityDataByType["proposal"]) : undefined;
  }

  private async now(id: string, data: EntityDataByType["proposal"]): Promise<PrintedProposal> {
    const content = await this.db.transaction((tx) => contentOfProposal(tx, id, data));
    // With the titles that the records it mentions have today.
    return { ...content, text: await this.documents.blocksOf("proposal", id) };
  }

  private async sent(id: string, sequence: number): Promise<PrintedProposal | undefined> {
    const [row] = await this.db
      .select()
      .from(proposalVersion)
      .where(and(eq(proposalVersion.proposalId, id), eq(proposalVersion.sequence, sequence)));
    return row?.content;
  }
}
