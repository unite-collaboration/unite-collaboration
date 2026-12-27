import { Injectable } from "@nestjs/common";
import {
  type Actor,
  buyerOf,
  comparePositions,
  contentOfInvoice,
  type Entity,
  type EntityDataByType,
  type EntityType,
  SETTINGS_ID,
  settingsDefaults,
} from "@unite/contracts";
import { DocumentsService } from "../documents/documents.service.js";
import { EntitiesService } from "../sync/entities.service.js";
import { dayOf } from "../sync/invoices.js";
import type { InvoiceFile } from "./invoices.service.js";
import { titleOfProposal, toProposalPdf } from "./proposal-pdf.js";

/** Where people read German. Nobody says which language a proposal is in. */
const GERMAN = ["AT", "DE", "CH", "LI"];

/** Makes the PDF of a proposal, always the way it is right now: it can still change after it was sent. */
@Injectable()
export class ProposalsService {
  constructor(
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
  ) {}

  async pdf(reader: Actor, id: string): Promise<InvoiceFile | undefined> {
    const found = await this.entities.get(reader, id);
    if (found?.type !== "proposal") return undefined;
    const proposal = found.data as EntityDataByType["proposal"];
    const read = async <T extends EntityType>(to: string | null) =>
      to ? ((await this.entities.get(reader, to)) as Entity<T> | undefined)?.data : undefined;
    const [linked, known, company, contact, text] = await Promise.all([
      this.entities.linkedTo(reader, "line_item", id) as Promise<Entity<"line_item">[]>,
      read<"settings">(SETTINGS_ID),
      read<"company">(proposal.companyId),
      read<"contact">(proposal.contactId),
      this.documents.blocksOf("proposal", id),
    ]);
    const settings = known ?? settingsDefaults;
    const items = linked.sort(comparePositions).map(({ data }) => data);
    const buyer = buyerOf(company, contact);
    const { discount } = proposal;
    const { seller, ...content } = contentOfInvoice({
      invoice: {
        taxCase: "standard",
        discount,
        servedFrom: null,
        servedUntil: null,
        kind: "invoice",
      },
      items,
      settings,
      buyer,
    });
    const printed = {
      proposal,
      items,
      text,
      seller,
      buyer: content.buyer,
      currency: content.currency,
      language: !buyer || GERMAN.includes(buyer.country) ? ("de" as const) : ("en" as const),
      day: proposal.sentOn ?? dayOf(new Date()),
      isSmallBusiness: settings.smallBusiness && items.every(({ taxRate }) => !taxRate),
    };
    const name = `${titleOfProposal(printed)} ${[...proposal.title].slice(0, 80).join("")}.pdf`;
    return { name, content: Buffer.from(await toProposalPdf(printed)) };
  }
}
