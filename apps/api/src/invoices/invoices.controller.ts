import { Controller, Get, NotFoundException, Param, Query, Res } from "@nestjs/common";
import type { Actor, PdfPages, SentVersion } from "@unite/contracts";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { InvoicesService } from "./invoices.service.js";
import { PagesService } from "./pages.service.js";
import { ProposalsService } from "./proposals.service.js";

const lists = z.enum(["invoices", "proposals"]);
type List = z.infer<typeof lists>;
/** Only of a proposal: which of those that were sent, in their order. Left out, it is the way it is now. */
const sequences = z.coerce.number().int().positive().optional();

/** What the customer gets: a proposal or an invoice as a PDF. */
@Controller(":list")
export class InvoicesController {
  constructor(
    private readonly invoices: InvoicesService,
    private readonly proposals: ProposalsService,
    private readonly drawing: PagesService,
  ) {}

  /** With `download`, browsers save it instead of showing it. */
  @Get(":id/pdf")
  async pdf(
    @CurrentActor() actor: Actor,
    @Param("list", { schema: lists }) list: List,
    @Param("id", { schema: z.uuid() }) id: string,
    @Query("download") download: string | undefined,
    @Query("sent", { schema: sequences }) sent: number | undefined,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.read(actor, list, id, sent);
    const place = download === undefined ? "inline" : "attachment";
    return reply
      .header("content-type", "application/pdf")
      .header("content-disposition", `${place}; filename*=UTF-8''${encodeURIComponent(file.name)}`)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, no-cache")
      .send(file.content);
  }

  /** The same as pictures, to look at it in the app. */
  @Get(":id/pages")
  async pages(
    @CurrentActor() actor: Actor,
    @Param("list", { schema: lists }) list: List,
    @Param("id", { schema: z.uuid() }) id: string,
    @Query("sent", { schema: sequences }) sent: number | undefined,
  ): Promise<PdfPages> {
    const { name, content, problems, attempt } = await this.read(actor, list, id, sent);
    // Whoever has made the template wants to see what is wrong. The file itself is one that works.
    const pages = await this.drawing.draw(attempt ?? content);
    return { name, pages, ...(problems.length > 0 && { problems }) };
  }

  /** The first page, for a card. */
  @Get(":id/preview")
  async preview(
    @CurrentActor() actor: Actor,
    @Param("list", { schema: lists }) list: List,
    @Param("id", { schema: z.uuid() }) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { content, attempt } = await this.read(actor, list, id);
    return reply
      .header("content-type", "image/webp")
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, no-cache")
      .send(await this.drawing.first(attempt ?? content));
  }

  /** Which versions of a proposal the customer has got. */
  @Get(":id/versions")
  async sentVersions(
    @CurrentActor() actor: Actor,
    @Param("list", { schema: lists }) list: List,
    @Param("id", { schema: z.uuid() }) id: string,
  ): Promise<SentVersion[]> {
    const found = list === "proposals" ? await this.proposals.versions(actor, id) : undefined;
    if (!found) throw new NotFoundException();
    return found;
  }

  private async read(actor: Actor, list: List, id: string, sent?: number) {
    const file = await (list === "invoices"
      ? this.invoices.pdf(actor, id)
      : this.proposals.pdf(actor, id, sent));
    if (!file) throw new NotFoundException();
    return file;
  }
}
