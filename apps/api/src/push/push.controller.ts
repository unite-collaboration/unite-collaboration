import { Body, Controller, Delete, Get, HttpCode, Put } from "@nestjs/common";
import { type PushDevice, type PushStatus, pushDeviceSchema } from "@unite/contracts";
import { CurrentPerson, type Person } from "../actors/auth.guard.js";
import { PushService } from "./push.service.js";

/** Whether the device that asks gets push messages. */
@Controller("push")
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get()
  async get(@CurrentPerson() { sessionId }: Person): Promise<PushStatus> {
    return {
      publicKey: await this.push.publicKey(),
      apple: this.push.reachesApps,
      on: await this.push.isOn(sessionId),
    };
  }

  @Put()
  @HttpCode(204)
  async add(
    @CurrentPerson() { sessionId }: Person,
    @Body({ schema: pushDeviceSchema }) device: PushDevice,
  ) {
    await this.push.add(sessionId, device);
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentPerson() { sessionId }: Person) {
    await this.push.remove(sessionId);
  }
}
