import { Controller, Get, Header, NotFoundException, Param } from "@nestjs/common";
import type { Correspondence } from "@unite/contracts";
import { z } from "zod";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { CorrespondenceService } from "./correspondence.service.js";

/** For people only: agents have an access of their own to emails, if somebody gives them one. */
@Controller("correspondence")
export class CorrespondenceController {
  constructor(private readonly correspondence: CorrespondenceService) {}

  /** What was written and arranged with a contact, or with everybody at a company. */
  @Get(":id")
  @Header("cache-control", "no-store")
  async with(
    @CurrentPerson() { actor }: Person,
    @Param("id", { schema: z.uuid() }) id: string,
  ): Promise<Correspondence> {
    const found = await this.correspondence.with(actor, id);
    if (!found) throw new NotFoundException();
    return found;
  }
}
