import { Body, Controller, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  type AddedVoices,
  addVoicesSchema,
  forgetVoicesSchema,
  type ReadVoice,
  readVoicesSchema,
  refuseVoiceSchema,
  type SharedVoices,
} from "@unite/contracts";
import type { z } from "zod";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { VoicesService } from "./voices.service.js";

/** For the apps of people. Agents never get here, so every route asks for a person. */
@Controller("voices")
export class VoicesController {
  constructor(private readonly voices: VoicesService) {}

  @Get()
  get(@CurrentPerson() _: Person): Promise<SharedVoices> {
    return this.voices.get();
  }

  @Post("read")
  @HttpCode(200)
  read(
    @CurrentPerson() _: Person,
    @Body({ schema: readVoicesSchema }) { ids }: z.infer<typeof readVoicesSchema>,
  ): Promise<ReadVoice[]> {
    return this.voices.read(ids);
  }

  @Post()
  @HttpCode(200)
  add(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: addVoicesSchema }) { voices }: z.infer<typeof addVoicesSchema>,
  ): Promise<AddedVoices> {
    return this.voices.add(actor.id, voices);
  }

  @Post("forget")
  @HttpCode(204)
  async forget(
    @CurrentPerson() _: Person,
    @Body({ schema: forgetVoicesSchema }) { ids }: z.infer<typeof forgetVoicesSchema>,
  ) {
    await this.voices.forget(ids);
  }

  @Put("refusals")
  @HttpCode(204)
  async refuse(
    @CurrentPerson() { actor }: Person,
    @Body({ schema: refuseVoiceSchema }) body: z.infer<typeof refuseVoiceSchema>,
  ) {
    await this.voices.refuse(actor.id, body);
  }
}
