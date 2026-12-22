import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import {
  type Actor,
  type EntityVersion,
  type PullResponse,
  type PushResponse,
  pullQuerySchema,
  pushRequestSchema,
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
    @Query({ schema: pullQuerySchema }) query: z.infer<typeof pullQuerySchema>,
  ): Promise<PullResponse> {
    return this.sync.pull(query.cursor, query.epoch);
  }

  @Get("entities/:id/history")
  history(@Param("id", { schema: z.uuid() }) id: string): Promise<EntityVersion[]> {
    return this.sync.history(id);
  }
}
