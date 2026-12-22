import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req } from "@nestjs/common";
import { type Invite, inviteSchema, joinWithPasskeySchema, linkSchema } from "@unite/contracts";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { CurrentPerson, type Person, Public } from "../actors/auth.guard.js";
import { InvitationsService } from "./invitations.service.js";
import { visitorOf } from "./visitor.js";

/** Every person can invite others. Agents cannot. */
@Controller("invitations")
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  list(@CurrentPerson() _: Person) {
    return this.invitations.list();
  }

  @Post()
  invite(@CurrentPerson() { actor }: Person, @Body({ schema: inviteSchema }) input: Invite) {
    return this.invitations.invite(input, actor);
  }

  @Post(":id/send")
  @HttpCode(200)
  sendAgain(@CurrentPerson() { actor }: Person, @Param("id", { schema: z.uuid() }) id: string) {
    return this.invitations.sendAgain(id, actor);
  }

  @Delete(":id")
  @HttpCode(204)
  async withdraw(@CurrentPerson() _: Person, @Param("id", { schema: z.uuid() }) id: string) {
    await this.invitations.withdraw(id);
  }

  /** What the link leads to. Not with GET, so that the token is in no log. */
  @Public()
  @Post("open")
  @HttpCode(200)
  open(
    @Body({ schema: linkSchema }) { token }: z.infer<typeof linkSchema>,
    @Req() request: FastifyRequest,
  ) {
    return this.invitations.open(token, visitorOf(request).place);
  }

  @Public()
  @Post("passkey")
  @HttpCode(200)
  passkey(
    @Body({ schema: joinWithPasskeySchema }) input: z.infer<typeof joinWithPasskeySchema>,
    @Req() request: FastifyRequest,
  ) {
    return this.invitations.askForPasskey(input.token, input.name, visitorOf(request).place);
  }
}
