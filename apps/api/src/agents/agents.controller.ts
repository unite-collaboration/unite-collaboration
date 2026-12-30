import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { type Actor, type ConnectAgent, connectAgentSchema } from "@unite/contracts";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { AgentsService } from "./agents.service.js";
import { GrantsService } from "./grants.service.js";
import { isAllowedWebhook } from "./webhook.js";

/** A person's own agent. Agents do everything else their owner does, but not this. */
@Controller("agent")
export class AgentsController {
  constructor(
    private readonly agents: AgentsService,
    private readonly grants: GrantsService,
  ) {}

  @Get()
  async get(@CurrentActor() actor: Actor) {
    return { connection: (await this.agents.connection(person(actor))) ?? null };
  }

  @Put()
  connect(@CurrentActor() actor: Actor, @Body({ schema: connectAgentSchema }) input: ConnectAgent) {
    if (!isAllowedWebhook(input.webhookUrl)) {
      throw new BadRequestException("The address has to start with https://api.anthropic.com/");
    }
    return this.agents.connect(person(actor), input);
  }

  @Delete("webhook")
  @HttpCode(204)
  async removeWebhook(@CurrentActor() actor: Actor) {
    await this.agents.removeWebhook(person(actor));
  }

  @Delete("token")
  @HttpCode(204)
  async removeToken(@CurrentActor() actor: Actor) {
    await this.agents.removeToken(person(actor));
  }

  @Delete("grants/:grantId")
  @HttpCode(204)
  async removeGrant(
    @CurrentActor() actor: Actor,
    @Param("grantId", { schema: z.uuid() }) grantId: string,
  ) {
    await this.grants.remove(person(actor), grantId);
  }

  @Post("test")
  @HttpCode(200)
  test(@CurrentActor() actor: Actor) {
    return this.agents.test(person(actor));
  }

  @Post("requests/:requestId/retry")
  @HttpCode(204)
  async retry(
    @CurrentActor() actor: Actor,
    @Param("requestId", { schema: z.uuid() }) requestId: string,
  ) {
    await this.agents.retry(person(actor), requestId);
  }

  @Post("requests/:requestId/cancel")
  @HttpCode(204)
  async cancel(
    @CurrentActor() actor: Actor,
    @Param("requestId", { schema: z.uuid() }) requestId: string,
  ) {
    await this.agents.cancel(person(actor), requestId);
  }

  @Delete()
  @HttpCode(204)
  async disconnect(@CurrentActor() actor: Actor) {
    await this.agents.disconnect(person(actor));
  }
}

function person(actor: Actor) {
  if (actor.kind !== "human") throw new ForbiddenException("Only people can manage their agent");
  return actor.id;
}
