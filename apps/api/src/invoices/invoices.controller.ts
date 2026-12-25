import { Controller, Get, NotFoundException, Param, Query, Res } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { InvoicesService } from "./invoices.service.js";

@Controller("invoices")
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  /** What the customer gets. With `download`, browsers save it instead of showing it. */
  @Get(":id/pdf")
  async pdf(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Query("download") download: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.invoices.pdf(actor, id);
    if (!file) throw new NotFoundException();
    const place = download === undefined ? "inline" : "attachment";
    return reply
      .header("content-type", "application/pdf")
      .header("content-disposition", `${place}; filename*=UTF-8''${encodeURIComponent(file.name)}`)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, no-cache")
      .send(file.content);
  }
}
