import { Injectable } from "@nestjs/common";
import type { Actor, SentVersion } from "@unite/contracts";
import { asc, eq } from "drizzle-orm";
import { AssetsService, fileName, languageOf } from "../assets/assets.service.js";
import { ContextService } from "../assets/context.service.js";
import { LibraryService } from "../assets/library.service.js";
import type { Look } from "../assets/look.js";
import { PrintedService } from "../assets/printed.service.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { proposalVersion } from "../database/schema.js";
import { EntitiesService } from "../sync/entities.service.js";
import type { PrintedProposal } from "../sync/printed-proposal.js";
import type { InvoiceFile } from "./invoices.service.js";
import { titleOfProposal } from "./texts.js";

/** Makes the PDF of a proposal: the way it is right now, or the way a version of it was sent. */
@Injectable()
export class ProposalsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly entities: EntitiesService,
    private readonly printed: PrintedService,
    private readonly contexts: ContextService,
    private readonly assets: AssetsService,
    private readonly library: LibraryService,
  ) {}

  async pdf(reader: Actor, id: string, sequence?: number): Promise<InvoiceFile | undefined> {
    const printed = await this.printed.proposal(reader, id, sequence);
    if (!printed) return undefined;
    const title = [...printed.proposal.title].slice(0, 80).join("");
    const name = fileName(`${titleOfProposal(printed)} ${title}`);
    const own = printed.look && (await this.draw(reader, id, printed, printed.look));
    if (own?.content && !own.problems.length) return { name, content: own.content, problems: [] };
    const safe = await this.library.builtIn("plain/proposal");
    const { content, problems } = await this.draw(reader, id, printed, safe);
    if (!content) throw new Error(`Proposal ${id} cannot be drawn: ${JSON.stringify(problems)}`);
    return {
      name,
      content,
      problems: own?.problems ?? problems,
      ...(own?.content && { attempt: own.content }),
    };
  }

  private async draw(reader: Actor, id: string, printed: PrintedProposal, look: Look) {
    const context = await this.contexts.ofProposal(reader, id, printed, languageOf(look.config));
    return this.assets.drawWith(look, context, titleOfProposal(printed), { date: printed.day });
  }

  /** What the customer has got so far, the first one first. */
  async versions(reader: Actor, id: string): Promise<SentVersion[] | undefined> {
    const found = await this.entities.get(reader, id);
    if (found?.type !== "proposal") return undefined;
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
}
