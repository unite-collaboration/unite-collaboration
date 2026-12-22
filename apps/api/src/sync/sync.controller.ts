import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  type Actor,
  type EntityVersion,
  type PullResponse,
  type PushResponse,
  pullQuerySchema,
  pushRequestSchema,
  type VersionChanges,
} from "@unite/contracts";
import { z } from "zod";
import { CurrentActor } from "../actors/auth.guard.js";
import { SyncService } from "./sync.service.js";

@Controller()
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post("sync/push")
  @HttpCode(200)
  async push(
    @CurrentActor() actor: Actor,
    @Body({ schema: pushRequestSchema }) body: z.infer<typeof pushRequestSchema>,
  ): Promise<PushResponse> {
    return { results: await this.sync.push(actor.id, body.mutations) };
  }

  @Get("sync/pull")
  pull(
    @CurrentActor() actor: Actor,
    @Query({ schema: pullQuerySchema }) query: z.infer<typeof pullQuerySchema>,
  ): Promise<PullResponse> {
    return this.sync.pull(actor, query.cursor, query.epoch);
  }

  @Get("entities/:id/history")
  history(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
  ): Promise<EntityVersion[]> {
    return this.sync.history(actor, id);
  }

  @Get("entities/:id/history/:version")
  async changes(
    @CurrentActor() actor: Actor,
    @Param("id", { schema: z.uuid() }) id: string,
    @Param("version", { schema: z.coerce.number().int().positive() }) version: number,
  ): Promise<VersionChanges> {
    const changes = await this.sync.changesIn(actor, id, version);
    if (!changes) throw new NotFoundException();
    return changes;
  }
}
