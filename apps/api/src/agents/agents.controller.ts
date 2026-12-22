import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { type Actor, type ConnectAgent, connectAgentSchema } from "@unite/contracts";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { AgentsService } from "./agents.service.js";
import { isAllowedWebhook } from "./webhook.js";

/** A person's own agent. Agents do everything else their owner does, but not this. */
@Controller("agent")
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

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

  @Post("token")
  @HttpCode(200)
  async renewToken(@CurrentActor() actor: Actor) {
    const token = await this.agents.renewToken(person(actor));
    if (!token) throw new NotFoundException();
    return { token };
  }

  @Post("test")
  @HttpCode(200)
  test(@CurrentActor() actor: Actor) {
    return this.agents.test(person(actor));
  }

  @Post("requests/:commentId/retry")
  @HttpCode(204)
  async retry(
    @CurrentActor() actor: Actor,
    @Param("commentId", { schema: z.uuid() }) commentId: string,
  ) {
    await this.agents.retry(person(actor), commentId);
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
